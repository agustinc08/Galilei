import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { Roles } from './decorators/roles.decorator';
import { AuthService } from './auth.service';
import { ROLES } from './constants';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import type { AuthenticatedUser } from './types/authenticated-user.type';
import { assertBrowserOrigin, browserSessionCookie } from './browser-session';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Public()
  @ApiOperation({ summary: 'Inicia sesión y devuelve credenciales de acceso' })
  async login(
    @Body() loginDto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const browser = request.get('X-Galilei-Session') === 'cookie';
    if (browser) assertBrowserOrigin(request);
    const result = await this.authService.login(loginDto);
    if (!browser) {
      response.setHeader('Cache-Control', 'no-store');
      return result;
    }
    browserSessionCookie(response, result.accessToken);
    return { user: result.user };
  }

  @Get('me')
  @Roles(
    ROLES.ADMIN,
    ROLES.OPERADOR,
    ROLES.LECTOR,
    ROLES.REVISOR,
    ROLES.JURISPRUDENCIA,
    ROLES.DIGESTO,
  )
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Devuelve el usuario autenticado' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.me(user);
  }

  @Post('logout')
  @ApiBearerAuth()
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.logout(user.id);
    browserSessionCookie(response);
    return result;
  }

  @Post('change-password')
  @Roles(
    ROLES.ADMIN,
    ROLES.OPERADOR,
    ROLES.LECTOR,
    ROLES.REVISOR,
    ROLES.JURISPRUDENCIA,
    ROLES.DIGESTO,
  )
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cambia password del usuario autenticado' })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.changePassword(user.id, dto);
    browserSessionCookie(response);
    return result;
  }
}
