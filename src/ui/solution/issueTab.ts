export type TabId = 'data' | 'weights' | 'methods' | 'solution';

/** Which editor tab an input issue belongs to, so the student can jump to it. */
export function issueTab(code: string): TabId {
  if (code.startsWith('editor.sub') || code.startsWith('editor.anp')) return 'methods';
  if (code.startsWith('editor.weight') || code.startsWith('editor.lambda') || code.startsWith('linmap.')) return 'weights';
  return 'data';
}
