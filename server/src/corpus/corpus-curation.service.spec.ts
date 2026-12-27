import { BadRequestException } from '@nestjs/common';
import { CorpusCurationService } from './corpus-curation.service';

describe('CorpusCurationService', () => {
  it('rejects unknown association decisions before touching the database', async () => {
    const prisma = {} as never;
    const service = new CorpusCurationService(prisma);
    await expect(
      service.reviewAssociation('association-1', 'PENDING' as never, 1, false),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('limits classification batch decisions to twenty rows', async () => {
    const prisma = {} as never;
    const service = new CorpusCurationService(prisma);
    await expect(
      service.batchClassifications(
        Array.from({ length: 21 }, (_, index) => `classification-${index}`),
        'APPROVED',
        1,
        false,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not overwrite a classification decided after the initial read', async () => {
    const old = {
      id: 'classification',
      documentId: 'doc',
      reviewStatus: 'SUGGESTED',
      category: 'Materia',
      value: 'Civil',
      updatedAt: new Date(0),
    };
    // The editor read the suggestion. A concurrent reviewer committed a rejection.
    let stored = 'REJECTED';
    const create = jest.fn();
    const update = jest.fn(({ data }: { data: { reviewStatus: string } }) => {
      stored = data.reviewStatus;
    });
    const updateMany = jest.fn(
      ({ where }: { where: { reviewStatus: string } }) =>
        Promise.resolve({ count: where.reviewStatus === stored ? 1 : 0 }),
    );
    const tx = {
      corpusDocumentClassification: { update, updateMany },
      accionLog: { create },
    };
    const prisma = {
      corpusDocumentClassification: {
        findUnique: jest.fn().mockResolvedValue(old),
      },
      $transaction: (fn: (client: typeof tx) => Promise<void>) => fn(tx),
    };
    const service = new CorpusCurationService(prisma as never);
    await expect(
      service.reviewClassification(old.id, 'APPROVED', 1, true),
    ).rejects.toMatchObject({ status: 409 });
    expect(stored).toBe('REJECTED');
    expect(create).not.toHaveBeenCalled();
  });

  it('requires an approved link to an existing sentence before selection', async () => {
    const prisma = {
      corpusDocument: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'doc-1',
          editorialStatus: 'REVIEW_PENDING',
          metadata: null,
        }),
      },
      corpusDocumentLink: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new CorpusCurationService(prisma as never);
    await expect(
      service.setJurisprudence(
        'doc-1',
        'SELECTED',
        'CASO_NOVEDOSO',
        undefined,
        1,
        false,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.corpusDocumentLink.findFirst).toHaveBeenCalledTimes(1);
  });
});

describe('institutional editorial scope', () => {
  it.each([false, true])(
    'restricts individual decisions to eligible documents even for admin=%s',
    async (admin) => {
      const findUnique = jest.fn().mockResolvedValue(null);
      const service = new CorpusCurationService({
        corpusDocumentAssociation: { findUnique },
        corpusDocumentClassification: { findUnique },
      } as never);
      await expect(
        service.reviewAssociation('a', 'REJECTED', 1, admin),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        service.reviewClassification('b', 'REJECTED', 1, admin),
      ).rejects.toMatchObject({ status: 404 });
      const allow = admin
        ? ['PUBLIC', 'INTERNAL', 'RESTRICTED']
        : ['PUBLIC', 'INTERNAL'];
      for (const [args] of findUnique.mock.calls as [{ where: object }][]) {
        expect(args.where).toMatchObject({
          document: {
            documentScope: 'GENERAL',
            ingestions: { some: {} },
            visibility: { in: allow },
          },
        });
      }
    },
  );

  it('counts only Digesto documents that can be listed and paginates them', async () => {
    const list = jest.fn<Promise<never[]>, [unknown]>().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(31);
    const rows = jest.fn().mockResolvedValue([]);
    const service = new CorpusCurationService({
      digestoCollection: {
        findMany: list,
        findFirst: jest.fn().mockResolvedValue({ id: 'one' }),
      },
      digestoCollectionMembership: { count, findMany: rows },
    } as never);
    await service.collections();
    const page = await service.collection('one', 2);
    expect(page).toMatchObject({ total: 31, page: 2 });
    expect(rows).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 30, take: 30 }),
    );
    const membership = (
      list.mock.calls[0][0] as {
        include: { _count: { select: { memberships: { where: object } } } };
      }
    ).include._count.select.memberships;
    expect(membership.where).toMatchObject({
      document: {
        documentScope: 'GENERAL',
        status: { in: ['INDEXED', 'OCR_REQUIRED'] },
      },
    });
    expect(count).toHaveBeenCalledWith({
      where: { collectionId: 'one', ...membership.where },
    });
  });
});
