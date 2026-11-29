import { sourceBlocks, inlineSource } from "./readable-source.js";

function Inline({ text }) {
  return inlineSource(text).map((part, index) => part.type === "strong" ? <strong key={index}>{part.text}</strong>
    : part.type === "code" ? <code key={index}>{part.text}</code>
    : part.type === "link" ? <a key={index} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>
    : <span key={index}>{part.text}</span>);
}
export default function ReadableSource({ content }) {
  return <div className="readable-source" aria-label="Lecture du document">
    {sourceBlocks(content).map((block, index) => {
      if (block.type === "heading") return <h4 key={index} className={`source-heading level-${block.level}`}><Inline text={block.text} /></h4>;
      if (block.type === "code") return <pre key={index}><code>{block.text}</code></pre>;
      if (block.type === "list") {
        const List = block.ordered ? "ol" : "ul";
        return <List key={index}>{block.items.map((item, row) => <li key={row}><Inline text={item} /></li>)}</List>;
      }
      if (block.type === "table") return <div key={index} className="source-table"><table><thead><tr>{block.headers.map((cell, column) => <th key={column}><Inline text={cell} /></th>)}</tr></thead><tbody>{block.rows.map((row, number) => <tr key={number}>{row.map((cell, column) => <td key={column}><Inline text={cell} /></td>)}</tr>)}</tbody></table></div>;
      return <p key={index}><Inline text={block.text} /></p>;
    })}
  </div>;
}
