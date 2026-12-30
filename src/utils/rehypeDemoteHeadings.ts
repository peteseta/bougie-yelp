interface Node {
  type: string;
  tagName?: string;
  children?: Node[];
}

/**
 * Posts use `#` for their sections, but the page's title is already its h1.
 * Moves every heading in those posts down a level.
 */
export default function rehypeDemoteHeadings() {
  return (tree: Node) => {
    const headings: Node[] = [];
    const collect = (node: Node) => {
      if (/^h[1-6]$/.test(node.tagName ?? "")) headings.push(node);
      node.children?.forEach(collect);
    };
    collect(tree);
    if (!headings.some(({ tagName }) => tagName === "h1")) return;
    for (const heading of headings)
      heading.tagName = `h${Math.min(6, Number(heading.tagName![1]) + 1)}`;
  };
}
