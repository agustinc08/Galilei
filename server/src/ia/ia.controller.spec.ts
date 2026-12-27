import { IaController } from './ia.controller';
import { OllamaService } from './ollama.service';

describe('public AI health', () => {
  it.each([true, false])('only exposes availability when ok=%s', async (ok) => {
    const ollama = new OllamaService();
    jest.spyOn(ollama, 'health').mockResolvedValue({
      ok,
      baseUrl: 'http://synthetic.invalid',
      generationModel: 'synthetic-generator',
      embeddingModel: 'synthetic-embedding',
      message: 'internal diagnostics',
    });
    const status = await new IaController(ollama).health();
    expect(status).toEqual({
      ok,
      message: ok ? 'Ollama disponible.' : 'Ollama no disponible.',
    });
  });
});
