import ts from 'typescript';
import { posix } from 'node:path';

const shared = new Set(['src/core/validation.ts', 'src/core/rng.ts', 'src/acoustics/config.ts']);
const forbidden = new Set(['window', 'document', 'globalThis', 'global', 'self', 'process', 'fetch', 'navigator', 'location', 'localStorage', 'sessionStorage', 'indexedDB', 'XMLHttpRequest', 'WebSocket', 'Worker', 'SharedWorker', 'SharedArrayBuffer', 'Atomics', 'Date', 'performance', 'crypto', 'require', 'eval', 'Function', 'Reflect', 'setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame']);

/** Regression guard over the complete owned dependency graph, not an adversarial
 * JavaScript sandbox. Runtime schemas and fixed-input counterfactuals are separate. */
export function auditMonsterBoundary(sources: ReadonlyMap<string, string>): { visited: string[]; failures: string[] } {
  const visited = new Set<string>(), failures: string[] = [];
  const visit = (file: string) => {
    if (visited.has(file)) return;
    visited.add(file);
    if (!/^src\/monster\/[^/]+\.ts$/.test(file) && !shared.has(file)) { failures.push(`${file}: forbidden dependency`); return; }
    const source = sources.get(file);
    if (source === undefined) { failures.push(`${file}: missing dependency`); return; }
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
    const reject = (node: ts.Node, reason: string) => failures.push(`${file}:${tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1}: ${reason}`);
    const dependency = (node: ts.Node, specifier: ts.Expression) => {
      if (!ts.isStringLiteral(specifier) || !specifier.text.startsWith('.')) { reject(node, 'non-relative dependency'); return; }
      const target = posix.normalize(posix.join(posix.dirname(file), specifier.text));
      visit(target.endsWith('.ts') ? target : `${target}.ts`);
    };
    const walk = (node: ts.Node) => {
      if (ts.isImportDeclaration(node)) dependency(node, node.moduleSpecifier);
      if (ts.isExportDeclaration(node) && node.moduleSpecifier) dependency(node, node.moduleSpecifier);
      if (ts.isImportEqualsDeclaration(node) || ts.isImportTypeNode(node) || node.kind === ts.SyntaxKind.ImportKeyword) reject(node, 'dynamic/alternate import');
      const propertyName = node.parent && ((ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
        || (ts.isPropertyAssignment(node.parent) && node.parent.name === node)
        || (ts.isPropertySignature(node.parent) && node.parent.name === node));
      if (ts.isIdentifier(node) && !propertyName && forbidden.has(node.text)) reject(node, `ambient capability ${node.text}`);
      if ((ts.isPropertyAccessExpression(node) && ['random', 'constructor', '__proto__'].includes(node.name.text))
        || (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression) && ['random', 'constructor', '__proto__'].includes(node.argumentExpression.text))) reject(node, 'nondeterministic or reflective property');
      ts.forEachChild(node, walk);
    };
    walk(tree);
  };
  for (const file of [...sources.keys()].filter((file) => file.startsWith('src/monster/')).sort()) visit(file);
  if (!visited.size) failures.push('No monster modules found.');
  return { visited: [...visited].sort(), failures };
}
