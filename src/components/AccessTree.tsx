import { COMPUTER_ID } from "../access";
import type { AccessView, TreeNode } from "../access";
import { useI18n } from "../i18n";
import { ChevronIcon, ComputerIcon, FileIcon, FolderIcon, WarningIcon } from "./icons";

interface Props {
  view: AccessView;
  selectedId: string | null;
  isOpen: (id: string) => boolean;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
}

/** The compressed tree of all folders with access (SPEC.md, Access tree). */
export function AccessTree({ view, selectedId, isOpen, onToggle, onSelect }: Props) {
  const { t } = useI18n();
  return (
    <nav className="access-tree" aria-labelledby="tree-heading">
      <h1 id="tree-heading">{t("tree.heading")}</h1>
      {view.computer && (
        <div className="row computer" data-selected={selectedId === COMPUTER_ID}>
          <button
            type="button"
            className="plain row-name"
            aria-current={selectedId === COMPUTER_ID}
            onClick={() => onSelect(COMPUTER_ID)}
          >
            <ComputerIcon />
            <span className="name">{t("tree.computer")}</span>
            {view.computer.attention && <Attention />}
          </button>
        </div>
      )}
      {view.tree.length > 0 ? (
        <Branch nodes={view.tree} selectedId={selectedId} isOpen={isOpen} onToggle={onToggle} onSelect={onSelect} />
      ) : (
        <p className="muted no-folders">{t("tree.empty")}</p>
      )}
    </nav>
  );
}

function Branch({ nodes, ...props }: { nodes: TreeNode[] } & Omit<Props, "view">) {
  const { t } = useI18n();
  const { selectedId, isOpen, onToggle, onSelect } = props;
  return (
    <ul className="tree">
      {nodes.map((node) => {
        const open = node.children.length > 0 && isOpen(node.id);
        const { location } = node;
        const attention = location?.attention || (!open && hasAttention(node.children));
        return (
          <li key={node.id}>
            <div className="row" data-selected={selectedId === node.id}>
              {node.children.length > 0 && (
                <button
                  type="button"
                  className="plain toggle"
                  aria-expanded={open}
                  aria-label={t(open ? "tree.collapse" : "tree.expand", { name: node.label })}
                  onClick={() => onToggle(node.id)}
                >
                  <ChevronIcon />
                </button>
              )}
              {location ? (
                <button
                  type="button"
                  className="plain row-name"
                  title={location.path}
                  aria-current={selectedId === node.id}
                  onClick={() => onSelect(node.id)}
                >
                  {location.isFile ? <FileIcon /> : <FolderIcon />}
                  <span className="name">{node.label}</span>
                  {attention && <Attention />}
                </button>
              ) : (
                // The toggle next to it does the same and is the one for keyboard and screen reader.
                <span className="row-name group" onClick={() => onToggle(node.id)}>
                  <span className="name">{node.label}</span>
                  {attention && <Attention />}
                </span>
              )}
            </div>
            {open && <Branch nodes={node.children} {...props} />}
          </li>
        );
      })}
    </ul>
  );
}

const hasAttention = (nodes: TreeNode[]): boolean =>
  nodes.some((node) => node.location?.attention || hasAttention(node.children));

function Attention() {
  const { t } = useI18n();
  return (
    <span className="attention" role="img" aria-label={t("tree.attention")}>
      <WarningIcon />
    </span>
  );
}
