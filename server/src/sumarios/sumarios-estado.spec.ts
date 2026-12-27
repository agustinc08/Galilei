import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import type { RoleName } from '../auth/constants';
import type { LogsService } from '../logs/logs.service';
import type { PrismaService } from '../prisma/prisma.service';
import { SentenciasController } from '../sentencias/sentencias.controller';
import type { SentenciasService } from '../sentencias/sentencias.service';
import { SumariosController } from './sumarios.controller';
import { SumariosService } from './sumarios.service';
import { UpdateSumarioDto } from './dto/update-sumario.dto';

const actor = (nombre: RoleName) =>
  ({ id: 12, rol: { nombre } }) as AuthenticatedUser;
const editor = actor('JURISPRUDENCIA');
const draft = { sentenciaId: 27, texto: 'Texto TEST' };
function fixture() {
  const written: unknown[] = [];
  const current = { ...draft, publicado: true, activo: true, id: 19 };
  const write = ({ data }: { data: object }) => {
    written.push(data);
    return Promise.resolve({ ...current, ...data });
  };
  const prisma = {
    sumario: {
      findUnique: () => Promise.resolve(current),
      findUniqueOrThrow: () => Promise.resolve(current),
      create: write,
      update: write,
    },
  } as unknown as PrismaService;
  const audit = {
    registrarAccion: () => Promise.resolve(),
  } as unknown as LogsService;
  return {
    written,
    controller: new SumariosController(new SumariosService(prisma, audit)),
  };
}

describe('Sumario status follows its dedicated operation', () => {
  it('refuses publication on creation by a text editor', async () => {
    const { controller, written } = fixture();
    await expect(
      Promise.resolve().then(() =>
        controller.create({ ...draft, publicado: true }, editor),
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(written).toEqual([]);
  });
  it('refuses withdrawal by a text editor and deactivation by an operator', async () => {
    const { controller, written } = fixture();
    await expect(
      controller.update(19, { publicado: false }, editor),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      controller.update(19, { activo: false }, actor('OPERADOR')),
    ).rejects.toMatchObject({ status: 403 });
    expect(written).toEqual([]);
  });
  it('keeps editing compatible without replaying protected state during a concurrent change', async () => {
    const { controller, written } = fixture();
    await controller.update(
      19,
      { publicado: true, activo: true, texto: 'Edición' },
      editor,
    );
    expect(written[0]).toMatchObject({ texto: 'Edición' });
    expect(written[0]).not.toHaveProperty('publicado');
    expect(written[0]).not.toHaveProperty('activo');
    await controller.update(19, { publicado: false }, actor('OPERADOR'));
    await controller.update(19, { activo: false }, actor('ADMIN'));
    expect(written[1]).toMatchObject({ publicado: false });
    expect(written[2]).toMatchObject({ activo: false });
  });
  it('rejects the entire batch when a state change is forbidden', async () => {
    const written: unknown[] = [];
    const service = {
      agregarSumariosLote: () => written.push(1),
    } as unknown as SentenciasService;
    const controller = new SentenciasController(service, {} as never);
    await expect(
      Promise.resolve().then(() =>
        controller.agregarSumariosLote(
          27,
          {
            sumarios: [{ texto: 'Uno' }, { texto: 'Dos', publicado: true }],
          },
          editor,
        ),
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(written).toEqual([]);
  });
  it.each([
    { texto: null },
    { texto: '   ' },
    { publicado: null },
    { activo: null },
    { sentenciaId: null },
  ])('rejects invalid non-nullable fields %j', async (data) => {
    expect(
      (await validate(plainToInstance(UpdateSumarioDto, data))).length,
    ).toBeGreaterThan(0);
  });
});
