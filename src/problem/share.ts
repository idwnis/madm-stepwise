/** Save / open a problem as JSON, and pack it into a shareable link (compressed, base64url). */
import { problemSchema, type Problem } from './model';

export const toJSON = (p: Problem) => JSON.stringify(p, null, 2);

export function fromJSON(text: string): Problem | null {
  try {
    const r = problemSchema.safeParse(JSON.parse(text));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** "z.<deflated>" when the browser can compress, otherwise "j.<plain>". */
export async function encodeProblem(p: Problem): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(p));
  if (typeof CompressionStream !== 'undefined') return `z.${b64url(await pipe(bytes, new CompressionStream('deflate-raw')))}`;
  return `j.${b64url(bytes)}`;
}

export async function decodeProblem(code: string): Promise<Problem | null> {
  try {
    const [kind, data] = [code.slice(0, 2), code.slice(2)];
    const bytes = unb64url(data);
    const raw = kind === 'z.' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
    return fromJSON(new TextDecoder().decode(raw));
  } catch {
    return null;
  }
}
