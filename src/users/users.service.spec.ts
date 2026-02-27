import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let repository: jest.Mocked<Partial<Repository<User>>>;

  const mockUser: User = {
    id: 'uuid-1234',
    email: 'test@example.com',
    password: 'hashedPassword123',
    refreshToken: null,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  };

  beforeEach(async () => {
    repository = {
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: repository,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create and save a new user', async () => {
      const email = 'test@example.com';
      const hashedPassword = 'hashedPassword123';

      repository.create!.mockReturnValue(mockUser);
      repository.save!.mockResolvedValue(mockUser);

      const result = await service.create(email, hashedPassword);

      expect(repository.create).toHaveBeenCalledWith({
        email,
        password: hashedPassword,
      });
      expect(repository.save).toHaveBeenCalledWith(mockUser);
      expect(result).toEqual(mockUser);
    });
  });

  describe('findByEmail', () => {
    it('should return a user if found by email', async () => {
      repository.findOne!.mockResolvedValue(mockUser);

      const result = await service.findByEmail('test@example.com');

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { email: 'test@example.com' },
      });
      expect(result).toEqual(mockUser);
    });

    it('should return null if user not found by email', async () => {
      repository.findOne!.mockResolvedValue(null);

      const result = await service.findByEmail('nonexistent@example.com');

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { email: 'nonexistent@example.com' },
      });
      expect(result).toBeNull();
    });
  });

  describe('findById', () => {
    it('should return a user if found by id', async () => {
      repository.findOne!.mockResolvedValue(mockUser);

      const result = await service.findById('uuid-1234');

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'uuid-1234' },
      });
      expect(result).toEqual(mockUser);
    });

    it('should return null if user not found by id', async () => {
      repository.findOne!.mockResolvedValue(null);

      const result = await service.findById('nonexistent-uuid');

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'nonexistent-uuid' },
      });
      expect(result).toBeNull();
    });
  });

  describe('updateRefreshToken', () => {
    it('should update the refresh token for a user', async () => {
      repository.update!.mockResolvedValue({ affected: 1 } as any);

      await service.updateRefreshToken('uuid-1234', 'newHashedToken');

      expect(repository.update).toHaveBeenCalledWith('uuid-1234', {
        refreshToken: 'newHashedToken',
      });
    });

    it('should set refresh token to null (logout)', async () => {
      repository.update!.mockResolvedValue({ affected: 1 } as any);

      await service.updateRefreshToken('uuid-1234', null);

      expect(repository.update).toHaveBeenCalledWith('uuid-1234', {
        refreshToken: null,
      });
    });
  });
});
