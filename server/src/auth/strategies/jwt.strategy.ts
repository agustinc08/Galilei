import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtPayload } from '../types/jwt-payload.type';

import { browserSessionToken } from '../browser-session';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        browserSessionToken,
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        nombre: true,
        apellido: true,
        email: true,
        activo: true,
        sessionVersion: true,
        createdAt: true,
        updatedAt: true,
        rol: {
          select: {
            id: true,
            nombre: true,
            descripcion: true,
          },
        },
      },
    });

    if (
      !usuario ||
      !usuario.activo ||
      usuario.sessionVersion !== payload.sessionVersion ||
      usuario.rol.nombre !== payload.rol
    ) {
      throw new UnauthorizedException('Token invalido o usuario inactivo');
    }

    const { sessionVersion: _sessionVersion, ...user } = usuario;
    void _sessionVersion;
    return user;
  }
}
