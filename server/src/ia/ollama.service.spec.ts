import { OllamaService } from './ollama.service';

describe('local inference contract', () => {
  const service = new OllamaService();
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(['{}', '{"response":"  "}', '{"response":9}', 'broken', 'null'])(
    'refuses to replace the previous draft with %s',
    async (payload) => {
      jest.spyOn(global, 'fetch').mockResolvedValue(new Response(payload));
      await expect(service.generate('test')).rejects.toMatchObject({
        status: 503,
      });
    },
  );

  it.each(['{"embedding":["a"]}', '{"embeddings":[[null]]}', 'broken'])(
    'rejects malformed numeric vectors from %s',
    async (payload) => {
      jest.spyOn(global, 'fetch').mockResolvedValue(new Response(payload));
      await expect(service.embeddings('test')).rejects.toMatchObject({
        status: 503,
      });
    },
  );

  it('keeps actionable offline failures independent of the internal URL', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('connection'));
    await expect(service.generate('test')).rejects.not.toThrow(
      /https?:|localhost/,
    );
  });

  it('retains accepted values', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(Response.json({ response: ' síntesis ' }))
      .mockResolvedValueOnce(Response.json({ embeddings: [[0, -1.5]] }));
    await expect(service.generate('test')).resolves.toEqual('síntesis');
    await expect(service.embeddings('test')).resolves.toEqual([0, -1.5]);
  });
});
