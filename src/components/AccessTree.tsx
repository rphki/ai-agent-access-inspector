import type { ReactNode } from "react";
import { allNodes, COMPUTER_ID, hasLess, hasMore } from "../access";
import type { Location, TreeNode } from "../access";
import { useI18n } from "../i18n";
import { ChangeIcon, ChevronIcon, ComputerIcon, FileIcon, FolderIcon, WarningIcon } from "./icons";

interface Props {
  view: { tree: TreeNode[]; computer: Location | null };
  selectedId: string | null;
  isOpen: (id: string) => boolean;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
}

interface TreeProps extends Props {
  /** Shown between the heading and the tree. */
  children?: ReactNode;
}

/** The compressed tree of all folders with access (SPEC.md, Access tree). */
export function AccessTree({ view, selectedId, isOpen, onToggle, onSelect, children }: TreeProps) {
  const { t } = useI18n();
  return (
    <nav className="access-tree" aria-labelledby="tree-heading">
      <h1 id="tree-heading">{t("tree.heading")}</h1>
      {children}
      {view.computer && (
        <div className={rowClass("row computer", view.computer)} data-selected={selectedId === COMPUTER_ID}>
          <button
            type="button"
            className="plain row-name"
            aria-current={selectedId === COMPUTER_ID}
            onClick={() => onSelect(COMPUTER_ID)}
          >
            <ComputerIcon />
            <span className="name">{t("tree.computer")}</span>
            <Marks locations={[view.computer]} />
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
        // A closed branch also stands for what is inside.
        const marks = <Marks locations={(open ? [node] : allNodes([node])).flatMap((n) => n.location ?? [])} />;
        return (
          <li key={node.id}>
            <div className={rowClass("row", location)} data-selected={selectedId === node.id}>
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
                  {marks}
                </button>
              ) : (
                // The toggle next to it does the same and is the one for keyboard and screen reader.
                <span className="row-name group" onClick={() => onToggle(node.id)}>
                  <span className="name">{node.label}</span>
                  {marks}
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

const rowClass = (base: string, location: Location | null) => (location?.gone ? `${base} gone` : base);

function Marks({ locations }: { locations: Location[] }) {
  return (
    <>
      <Changes more={locations.some(hasMore)} less={locations.some(hasLess)} />
      {locations.some((location) => location.attention) && <Attention />}
    </>
  );
}

/** Dots for access that is new or gone since the state before. */
export function Changes({ more, less }: { more: boolean; less: boolean }) {
  const { t } = useI18n();
  return (
    <>
      {more && (
        <span className="change" role="img" aria-label={t("history.more")}>
          <ChangeIcon kind="more" />
        </span>
      )}
      {less && (
        <span className="change" role="img" aria-label={t("history.less")}>
          <ChangeIcon kind="less" />
        </span>
      )}
    </>
  );
}

function Attention() {
  const { t } = useI18n();
  return (
    <span className="attention" role="img" aria-label={t("tree.attention")}>
      <WarningIcon />
    </span>
  );
}
