import { ConflictException, Injectable, NotFoundException, } from '@nestjs/common';
import { PasswordService } from '../auth/password.service';
import { Prisma, Role, UserStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { PaginatedUsersDto, UserDto } from './dto/user-response.dto';
import { ApiRole, toPrismaRole } from './role.mapper';
import { toApiUser } from './user.mapper';
import { safeUserSelect } from './user-select';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
  ) {}

  async create(dto: CreateUserDto): Promise<UserDto> {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await this.passwordService.hash(dto.password);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash,
          role: toPrismaRole(dto.role),
        },
        select: safeUserSelect,
      });

      return toApiUser(user);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A user with this email already exists');
      }

      throw error;
    }
  }

  async findAll(
    query: ListUsersQueryDto,
    activeRespondentsOnly = false,
  ): Promise<PaginatedUsersDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.UserWhereInput | undefined = activeRespondentsOnly
      ? { role: Role.RESPONDENT, status: UserStatus.ACTIVE }
      : query.role
        ? { role: toPrismaRole(query.role) }
        : undefined;

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          ...safeUserSelect,
          status: true,
          _count: {
            select: {
              forms: { where: { deletedAt: null } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map(({ _count, status, ...user }) => ({
        ...toApiUser(user),
        status,
        formsOwned: _count.forms,
      })),
      page,
      limit,
      total,
    };
  }

  async updateRole(userId: string, role: ApiRole): Promise<UserDto> {
    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: { role: toPrismaRole(role) },
        select: safeUserSelect,
      });

      return toApiUser(user);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('User not found');
      }

      throw error;
    }
  }
}
