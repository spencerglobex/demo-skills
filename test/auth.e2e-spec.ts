import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { AuthModule } from '../src/auth/auth.module';
import { User } from '../src/users/entities/user.entity';

describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [
            () => ({
              JWT_SECRET: 'test-secret-key-for-e2e-tests',
              JWT_ACCESS_EXPIRY: '15m',
              JWT_REFRESH_EXPIRY: '7d',
              BCRYPT_SALT_ROUNDS: '4',
            }),
          ],
        }),
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [User],
          synchronize: true,
        }),
        ThrottlerModule.forRoot({
          throttlers: [{ ttl: 60000, limit: 10 }],
        }),
        AuthModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();
  }, 30000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  const validUser = {
    email: 'test@example.com',
    password: 'StrongPass1',
  };

  describe('POST /auth/register', () => {
    it('should register a new user and return tokens (201)', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send(validUser)
        .expect(201);

      expect(response.body).toHaveProperty('access_token');
      expect(response.body).toHaveProperty('refresh_token');
      expect(typeof response.body.access_token).toBe('string');
      expect(typeof response.body.refresh_token).toBe('string');
    });

    it('should reject duplicate email registration (409)', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send(validUser)
        .expect(409);
    });

    it('should reject invalid password - too short (400)', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'short@example.com', password: 'Sh1' })
        .expect(400);
    });

    it('should reject invalid password - no uppercase (400)', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'noup@example.com', password: 'nouppercase1' })
        .expect(400);
    });

    it('should reject invalid password - no number (400)', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'nonum@example.com', password: 'NoNumberHere' })
        .expect(400);
    });

    it('should reject invalid email format (400)', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'not-an-email', password: 'StrongPass1' })
        .expect(400);
    });
  });

  describe('POST /auth/login', () => {
    it('should login successfully and return tokens (201)', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send(validUser)
        .expect(201);

      expect(response.body).toHaveProperty('access_token');
      expect(response.body).toHaveProperty('refresh_token');
    });

    it('should reject wrong password (401)', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: validUser.email, password: 'WrongPass1' })
        .expect(401);
    });

    it('should reject unknown email (401)', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'unknown@example.com', password: 'StrongPass1' })
        .expect(401);
    });
  });

  describe('POST /auth/refresh', () => {
    let refreshToken: string;

    beforeAll(async () => {
      // Login to get a valid refresh token
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send(validUser)
        .expect(201);

      refreshToken = response.body.refresh_token;
    });

    it('should refresh tokens successfully (201)', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: refreshToken })
        .expect(201);

      expect(response.body).toHaveProperty('access_token');
      expect(response.body).toHaveProperty('refresh_token');
      expect(typeof response.body.access_token).toBe('string');
      expect(typeof response.body.refresh_token).toBe('string');
    });

    it('should reject invalid refresh token (403)', async () => {
      await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: 'invalid-token' })
        .expect(403);
    });
  });

  describe('GET /auth/profile', () => {
    let accessToken: string;

    beforeAll(async () => {
      // Register a fresh user for profile tests
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'profile@example.com', password: 'StrongPass1' })
        .expect(201);

      accessToken = response.body.access_token;
    });

    it('should return user profile with valid token (200)', async () => {
      const response = await request(app.getHttpServer())
        .get('/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('email', 'profile@example.com');
      // Should NOT include sensitive fields
      expect(response.body).not.toHaveProperty('password');
      expect(response.body).not.toHaveProperty('refreshToken');
    });

    it('should reject request without token (401)', async () => {
      await request(app.getHttpServer()).get('/auth/profile').expect(401);
    });

    it('should reject request with invalid token (401)', async () => {
      await request(app.getHttpServer())
        .get('/auth/profile')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);
    });
  });

  describe('Rate limiting', () => {
    it(
      'should return 429 when rate limit is exceeded',
      async () => {
        // Create a fresh app instance with very low rate limit for this test
        const rateLimitModule: TestingModule =
          await Test.createTestingModule({
            imports: [
              ConfigModule.forRoot({
                isGlobal: true,
                load: [
                  () => ({
                    JWT_SECRET: 'test-secret-key-for-e2e-tests',
                    JWT_ACCESS_EXPIRY: '15m',
                    JWT_REFRESH_EXPIRY: '7d',
                  }),
                ],
              }),
              TypeOrmModule.forRoot({
                type: 'better-sqlite3',
                database: ':memory:',
                entities: [User],
                synchronize: true,
              }),
              ThrottlerModule.forRoot({
                throttlers: [{ ttl: 60000, limit: 3 }],
              }),
              AuthModule,
            ],
          }).compile();

        const rateLimitApp = rateLimitModule.createNestApplication();
        rateLimitApp.useGlobalPipes(new ValidationPipe());
        await rateLimitApp.init();

        try {
          const server = rateLimitApp.getHttpServer();
          const payload = {
            email: 'ratelimit@example.com',
            password: 'WrongPass1',
          };

          // Send requests up to the limit
          for (let i = 0; i < 3; i++) {
            await request(server).post('/auth/login').send(payload);
          }

          // This request should be rate limited
          await request(server).post('/auth/login').send(payload).expect(429);
        } finally {
          await rateLimitApp.close();
        }
      },
      30000,
    );
  });
});
