import { describe, it, expect } from "vitest";
import {
  createMemoryBackend,
  defaultBackend,
  readEnvelope,
  writeEnvelope,
} from "../../src/services/storage";

const KEY = "test.key";

describe("defaultBackend", () => {
  it("无 localStorage 的环境降级为可用的内存后端", () => {
    const backend = defaultBackend();
    backend.setItem(KEY, "value");
    expect(backend.getItem(KEY)).toBe("value");
    expect(backend.getItem("missing")).toBeNull();
  });
});

describe("storage envelope", () => {
  it("写入后可读回", () => {
    const backend = createMemoryBackend();
    expect(writeEnvelope(backend, KEY, 1, { hello: "世界" })).toBe(true);
    expect(readEnvelope(backend, KEY, 1, {})).toEqual({ hello: "世界" });
  });

  it("缺失键返回 fallback", () => {
    const backend = createMemoryBackend();
    expect(readEnvelope(backend, KEY, 1, { d: 1 })).toEqual({ d: 1 });
  });

  it("损坏的 JSON 返回 fallback", () => {
    const backend = createMemoryBackend({ [KEY]: "{not json" });
    expect(readEnvelope(backend, KEY, 1, { d: 1 })).toEqual({ d: 1 });
  });

  it("非对象内容返回 fallback", () => {
    const backend = createMemoryBackend({ [KEY]: '"just a string"' });
    expect(readEnvelope(backend, KEY, 1, { d: 1 })).toEqual({ d: 1 });
    backend.setItem(KEY, "42");
    expect(readEnvelope(backend, KEY, 1, { d: 1 })).toEqual({ d: 1 });
  });

  it("缺 version/data 字段返回 fallback", () => {
    const backend = createMemoryBackend({ [KEY]: '{"data":{"d":2}}' });
    expect(readEnvelope(backend, KEY, 1, { d: 1 })).toEqual({ d: 1 });
    backend.setItem(KEY, '{"version":1}');
    expect(readEnvelope(backend, KEY, 1, { d: 1 })).toEqual({ d: 1 });
  });

  it("未来版本返回 fallback（不猜测）", () => {
    const backend = createMemoryBackend({ [KEY]: '{"version":99,"data":{"d":9}}' });
    expect(readEnvelope(backend, KEY, 1, { d: 1 })).toEqual({ d: 1 });
  });

  it("旧版本走 migrate", () => {
    const backend = createMemoryBackend({ [KEY]: '{"version":1,"data":{"old":true}}' });
    const result = readEnvelope<{ d: number }>(
      backend,
      KEY,
      2,
      { d: 0 },
      (from, data) => {
        expect(from).toBe(1);
        expect(data).toEqual({ old: true });
        return { d: 42 };
      },
    );
    expect(result).toEqual({ d: 42 });
  });

  it("migrate 抛错返回 fallback", () => {
    const backend = createMemoryBackend({ [KEY]: '{"version":1,"data":{}}' });
    const result = readEnvelope(backend, KEY, 2, { d: 1 }, () => {
      throw new Error("boom");
    });
    expect(result).toEqual({ d: 1 });
  });

  it("migrate 返回 undefined 时用 fallback", () => {
    const backend = createMemoryBackend({ [KEY]: '{"version":1,"data":{}}' });
    expect(readEnvelope(backend, KEY, 2, { d: 1 }, () => undefined)).toEqual({ d: 1 });
  });

  it("写入失败（配额超限）返回 false 而不抛错", () => {
    const backend = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(writeEnvelope(backend, KEY, 1, { a: 1 })).toBe(false);
  });

  it("createMemoryBackend 支持初始值", () => {
    const backend = createMemoryBackend({ a: "1" });
    expect(backend.getItem("a")).toBe("1");
    expect(backend.getItem("missing")).toBeNull();
  });
});
