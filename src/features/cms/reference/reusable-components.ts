/**
 * Reusable components ("symbols" / "global widgets") — generalised beyond
 * the original spec's 3 fixed blocks. Matches `cms_components` in
 * migrations-sketch/002. A page's block tree can reference a component by
 * id instead of inlining its content; the resolver below is what the
 * renderer calls before drawing the page, so every placement reflects the
 * component's current, latest content.
 *
 * Block-tree shape here is intentionally generic ({ type, props, children })
 * rather than Mailpurse's exact internal shape — confirm the precise field
 * names against `page-builder/page-builder-internals/schemas/section.js`
 * and `elementRegistry.js` (both in this upload) when wiring this in; the
 * RESOLUTION LOGIC below is correct regardless of the exact prop names.
 */

export type BlockNode = {
  id: string;
  type: string; // e.g. "section", "heading", "component_ref"
  props?: Record<string, unknown>;
  children?: BlockNode[];
};

export type ComponentRefNode = BlockNode & {
  type: "component_ref";
  props: { componentId: string };
};

export function isComponentRef(node: BlockNode): node is ComponentRefNode {
  return node.type === "component_ref" && typeof node.props?.componentId === "string";
}

/**
 * Walks a page's block tree and replaces every `component_ref` node with
 * the referenced component's current content, recursively (a component
 * can itself reference another component — cap the depth so a cycle
 * can't hang the renderer).
 */
export function resolveComponents(
  tree: BlockNode[],
  components: ReadonlyMap<string, BlockNode[]>,
  maxDepth = 5,
): BlockNode[] {
  function resolveNode(node: BlockNode, depth: number): BlockNode[] {
    if (isComponentRef(node)) {
      if (depth >= maxDepth) {
        return [{ id: node.id, type: "component_ref_error", props: { reason: "max_depth_exceeded", componentId: node.props.componentId } }];
      }
      const content = components.get(node.props.componentId);
      if (!content) {
        return [{ id: node.id, type: "component_ref_error", props: { reason: "missing_component", componentId: node.props.componentId } }];
      }
      return content.flatMap((n) => resolveNode(n, depth + 1));
    }
    if (!node.children?.length) return [node];
    return [{ ...node, children: node.children.flatMap((c) => resolveNode(c, depth)) }];
  }
  return tree.flatMap((n) => resolveNode(n, 0));
}

/**
 * "Save as component" — the editor action that turns an existing block
 * on a page into a reusable component: insert the block's current
 * content as a new `cms_components` row, then replace that block in the
 * page with a `component_ref` pointing at it. The page's visible content
 * doesn't change; only how it's stored does.
 */
export function extractAsComponent(block: BlockNode, newComponentId: string): { componentContent: BlockNode[]; replacement: ComponentRefNode } {
  return {
    componentContent: [block],
    replacement: { id: block.id, type: "component_ref", props: { componentId: newComponentId } },
  };
}
