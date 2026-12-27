import { Injectable, ServiceUnavailableException } from '@nestjs/common';

type GenerateResponse = {
  response?: string;
};

type EmbeddingResponse = {
  embedding?: number[];
  embeddings?: number[][];
};

@Injectable()
export class OllamaService {
  readonly baseUrl =
    process.env.OLLAMA_BASE_URL ??
    process.env.OLLAMA_URL ??
    'http://localhost:11434';
  readonly generationModel =
    process.env.OLLAMA_GENERATION_MODEL ?? process.env.OLLAMA_MODEL ?? 'llama3';
  readonly embeddingModel =
    process.env.OLLAMA_EMBEDDING_MODEL ??
    process.env.OLLAMA_EMBEDDINGS_MODEL ??
    'nomic-embed-text';

  async health() {
    try {
      const response = await this.fetchWithTimeout(
        '/api/tags',
        { method: 'GET' },
        4001,
      );
      await response.body?.cancel();
      if (!response.ok) {
        return {
          ok: false,
          baseUrl: this.baseUrl,
          generationModel: this.generationModel,
          embeddingModel: this.embeddingModel,
          message: `Ollama respondio ${response.status}.`,
        };
      }

      return {
        ok: true,
        baseUrl: this.baseUrl,
        generationModel: this.generationModel,
        embeddingModel: this.embeddingModel,
        message: 'Ollama disponible.',
      };
    } catch {
      return {
        ok: false,
        baseUrl: this.baseUrl,
        generationModel: this.generationModel,
        embeddingModel: this.embeddingModel,
        message:
          'No se pudo conectar con Ollama. Volvé a intentarlo más tarde.',
      };
    }
  }

  async generate(prompt: string): Promise<string> {
    const response = await this.fetchWithTimeout(
      '/api/generate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.generationModel,
          prompt,
          stream: false,
          options: { temperature: 0.2 },
        }),
      },
      120000,
    ).catch(() => {
      throw this.ollamaUnavailable('generar la reseña');
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new ServiceUnavailableException(
        `Ollama no pudo generar la reseña. Código: ${response.status}.`,
      );
    }

    const payload = await this.readJson<GenerateResponse>(response);
    const draft =
      typeof payload?.response === 'string' ? payload.response.trim() : '';
    if (!draft) {
      throw new ServiceUnavailableException(
        'No se obtuvo una reseña. Volvé a intentarlo más tarde.',
      );
    }
    return draft;
  }

  async embeddings(text: string): Promise<number[]> {
    const input = text.trim();
    if (!input) {
      return [];
    }

    const response = await this.fetchWithTimeout(
      '/api/embeddings',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.embeddingModel,
          prompt: input,
        }),
      },
      30000,
    ).catch(() => {
      throw this.ollamaUnavailable('generar embeddings');
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new ServiceUnavailableException(
        `Ollama no pudo generar embeddings. Codigo: ${response.status}.`,
      );
    }

    const payload = await this.readJson<EmbeddingResponse>(response);
    const embedding = payload?.embedding ?? payload?.embeddings?.[0] ?? [];
    if (
      !Array.isArray(embedding) ||
      embedding.length === 0 ||
      !embedding.every(Number.isFinite)
    ) {
      throw new ServiceUnavailableException(
        'Ollama no devolvio un embedding valido.',
      );
    }

    return embedding;
  }

  private async fetchWithTimeout(
    path: string,
    init: RequestInit,
    timeoutMs: number,
  ) {
    // Keep the deadline active while reading the body, even after receipt of headers.
    return fetch(`${this.baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  }

  private async readJson<T>(response: Response): Promise<T> {
    try {
      return (await response.json()) as T;
    } catch {
      throw new ServiceUnavailableException(
        'La respuesta del modelo está incompleta. Volvé a intentarlo más tarde.',
      );
    }
  }

  private ollamaUnavailable(action: string) {
    return new ServiceUnavailableException(
      `No se pudo conectar con Ollama para ${action}. Volvé a intentarlo más tarde.`,
    );
  }
}
