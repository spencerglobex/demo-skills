import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

// Mock the entire bcrypt module
jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

// Import the mocked bcrypt after jest.mock declaration
import * as bcrypt from 'bcrypt';

const mockedBcryptHash = bcrypt.hash as jest.Mock;
const mockedBcryptCompare = bcrypt.compare as jest.Mock;

describe('AuthService', () => {
  let authService: AuthService;
  let usersService: jest.Mocked<Partial<UsersService>>;
  let jwtService: jest.Mocked<Partial<JwtService>>;
  let configService: jest.Mocked<Partial<ConfigService>>;

  const mockUser = {
    id: 'uuid-1234',
    email: 'test@example.com',
    password: 'hashedPassword',
    refreshToken: 'hashedRefreshToken',
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  };

  beforeEach(async () => {
    usersService = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      updateRefreshToken: jest.fn(),
    };

    jwtService = {
      signAsync: jest.fn(),
      verifyAsync: jest.fn(),
    };

    configService = {
      get: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);

    // Default config values
    configService.get!.mockImplementation((key: string) => {
      const config: Record<string, string> = {
        JWT_ACCESS_EXPIRY: '15m',
        JWT_REFRESH_EXPIRY: '7d',
      };
      return config[key];
    });

    // Default JWT signing
    jwtService.signAsync!.mockResolvedValueOnce('access-token-value');
    jwtService.signAsync!.mockResolvedValueOnce('refresh-token-value');

    // Default bcrypt mocks
    mockedBcryptHash.mockResolvedValue('hashed');
    mockedBcryptCompare.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(authService).toBeDefined();
  });

  describe('register', () => {
    it('should register a new user and return tokens', async () => {
      usersService.findByEmail!.mockResolvedValue(null);
      usersService.create!.mockResolvedValue(mockUser as any);
      usersService.updateRefreshToken!.mockResolvedValue(undefined);

      const result = await authService.register(
        'test@example.com',
        'Password1',
      );

      expect(usersService.findByEmail).toHaveBeenCalledWith(
        'test@example.com',
      );
      expect(mockedBcryptHash).toHaveBeenCalledWith('Password1', 10);
      expect(usersService.create).toHaveBeenCalledWith(
        'test@example.com',
        'hashed',
      );
      expect(result).toEqual({
        access_token: 'access-token-value',
        refresh_token: 'refresh-token-value',
      });
      expect(usersService.updateRefreshToken).toHaveBeenCalledWith(
        'uuid-1234',
        'hashed',
      );
    });

    it('should throw ConflictException when email already exists', async () => {
      usersService.findByEmail!.mockResolvedValue(mockUser as any);

      await expect(
        authService.register('test@example.com', 'Password1'),
      ).rejects.toThrow(ConflictException);

      expect(usersService.findByEmail).toHaveBeenCalledWith(
        'test@example.com',
      );
      expect(usersService.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('should login successfully and return tokens', async () => {
      usersService.findByEmail!.mockResolvedValue(mockUser as any);
      usersService.updateRefreshToken!.mockResolvedValue(undefined);
      mockedBcryptCompare.mockResolvedValue(true);

      const result = await authService.login(
        'test@example.com',
        'Password1',
      );

      expect(usersService.findByEmail).toHaveBeenCalledWith(
        'test@example.com',
      );
      expect(mockedBcryptCompare).toHaveBeenCalledWith(
        'Password1',
        'hashedPassword',
      );
      expect(result).toEqual({
        access_token: 'access-token-value',
        refresh_token: 'refresh-token-value',
      });
    });

    it('should throw UnauthorizedException when email is not found', async () => {
      usersService.findByEmail!.mockResolvedValue(null);

      await expect(
        authService.login('unknown@example.com', 'Password1'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when password is wrong', async () => {
      usersService.findByEmail!.mockResolvedValue(mockUser as any);
      mockedBcryptCompare.mockResolvedValue(false);

      await expect(
        authService.login('test@example.com', 'WrongPass1'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refreshTokens', () => {
    beforeEach(() => {
      // Reset signAsync mocks for refresh tests (they get consumed in top-level beforeEach)
      jwtService.signAsync!.mockReset();
      jwtService.signAsync!.mockResolvedValueOnce('new-access-token');
      jwtService.signAsync!.mockResolvedValueOnce('new-refresh-token');
    });

    it('should refresh tokens successfully', async () => {
      jwtService.verifyAsync!.mockResolvedValue({
        sub: 'uuid-1234',
        email: 'test@example.com',
      });
      usersService.findById!.mockResolvedValue(mockUser as any);
      usersService.updateRefreshToken!.mockResolvedValue(undefined);
      mockedBcryptCompare.mockResolvedValue(true);
      mockedBcryptHash.mockResolvedValue('newHashedRefresh');

      const result = await authService.refreshTokens('valid-refresh-token');

      expect(jwtService.verifyAsync).toHaveBeenCalledWith(
        'valid-refresh-token',
      );
      expect(usersService.findById).toHaveBeenCalledWith('uuid-1234');
      expect(mockedBcryptCompare).toHaveBeenCalledWith(
        'valid-refresh-token',
        'hashedRefreshToken',
      );
      expect(result).toEqual({
        access_token: 'new-access-token',
        refresh_token: 'new-refresh-token',
      });
    });

    it('should throw ForbiddenException when JWT is invalid', async () => {
      jwtService.verifyAsync!.mockRejectedValue(new Error('Invalid token'));

      await expect(
        authService.refreshTokens('invalid-jwt-token'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when user is not found', async () => {
      jwtService.verifyAsync!.mockResolvedValue({
        sub: 'nonexistent-uuid',
        email: 'test@example.com',
      });
      usersService.findById!.mockResolvedValue(null);

      await expect(
        authService.refreshTokens('valid-jwt-but-no-user'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when user has no stored refresh token', async () => {
      jwtService.verifyAsync!.mockResolvedValue({
        sub: 'uuid-1234',
        email: 'test@example.com',
      });
      usersService.findById!.mockResolvedValue({
        ...mockUser,
        refreshToken: null,
      } as any);

      await expect(
        authService.refreshTokens('valid-jwt-but-no-stored-token'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when refresh token does not match', async () => {
      jwtService.verifyAsync!.mockResolvedValue({
        sub: 'uuid-1234',
        email: 'test@example.com',
      });
      usersService.findById!.mockResolvedValue(mockUser as any);
      mockedBcryptCompare.mockResolvedValue(false);

      await expect(
        authService.refreshTokens('mismatched-refresh-token'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
