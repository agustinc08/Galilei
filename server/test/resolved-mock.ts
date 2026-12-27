import { jest } from '@jest/globals';

export function resolvedMock<T>(
  value: T,
): jest.Mock<(...args: unknown[]) => Promise<T>> {
  return jest.fn<(...args: unknown[]) => Promise<T>>().mockResolvedValue(value);
}
