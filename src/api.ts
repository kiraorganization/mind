import type {
  AuditEntry, Collection, Doc, Entity, Message, Note, Project, Relation, Tag, Chunk,
} from './lib/core';
import type { SearchIndex } from './lib/search';
import type { ProviderConfig } from './lib/rag';
import type { PluginDef, PluginContext } from './lib/plugins';
import type { T, Lang } from './i18n';

export type View =
  | 'dashboard' | 'library' | 'reader' | 'search' | 'assistant'
  | 'graph' | 'notes' | 'projects' | 'collections' | 'sync' | 'settings';

export interface Api {
  t: T;
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: 'dark' | 'light';
  setTheme: (t: 'dark' | 'light') => void;
  fontSize: number;
  setFontSize: (n: number) => void;

  docs: Doc[];
  notes: Note[];
  projects: Project[];
  tags: Tag[];
  collections: Collection[];
  entities: Entity[];
  relations: Relation[];
  msgs: Message[];
  audit: AuditEntry[];
  index: SearchIndex;
  chunksOf: (docId: string) => Chunk[];

  view: View;
  go: (v: View) => void;
  openDoc: (id: string) => void;
  currentDoc: Doc | null;
  setCurrentDocId: (id: string | null) => void;

  importFiles: (files: File[]) => Promise<void>;
  deleteDoc: (id: string) => Promise<void>;
  updateDoc: (id: string, patch: Partial<Doc>) => Promise<void>;
  saveNote: (n: Partial<Note> & { title: string; body: string }) => Promise<Note>;
  deleteNote: (id: string) => Promise<void>;
  saveProject: (p: Partial<Project> & { name: string }) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  saveCollection: (name: string) => Promise<void>;
  deleteCollection: (id: string) => Promise<void>;
  addTag: (name: string) => Promise<void>;
  removeTag: (id: string) => Promise<void>;
  toggleDocTag: (docId: string, tag: string) => Promise<void>;
  assignDocProject: (docId: string, projectId: string | undefined) => Promise<void>;
  saveEntity: (e: Partial<Entity> & { name: string }) => Promise<void>;
  deleteEntity: (id: string) => Promise<void>;
  mergeEntity: (keepId: string, dropId: string) => Promise<void>;
  addRelation: (from: string, to: string, type: Relation['type']) => Promise<void>;
  deleteRelation: (id: string) => Promise<void>;

  ask: (q: string) => Promise<void>;
  asking: boolean;
  clearChat: () => Promise<void>;

  provider: ProviderConfig;
  setProvider: (p: ProviderConfig) => Promise<void>;

  exportBundle: (encrypt: boolean, passphrase?: string) => Promise<{ name: string; checksum: string }>;
  importBundle: (file: File, passphrase?: string) => Promise<{ added: number; updated: number; conflicts: number; checksum: string }>;

  syncEvents: { id: string; ts: number; kind: string; detail: string; verified: boolean }[];
  deviceId: string;

  plugins: PluginDef[];
  installPlugin: (src: string, fileName: string) => Promise<PluginDef>;
  runCommand: (pluginId: string, cmdId: string) => Promise<void>;

  toast: (msg: string, kind?: 'ok' | 'err' | '') => void;
  lock: { enabled: boolean } | null;
  setLockPassphrase: (p: string | null) => Promise<void>;
  lockNow: () => void;
  clearAllData: () => Promise<void>;
  importing: { name: string; status: string; msg: string } | null;
  seedDemo: () => Promise<void>;
  storage: { used: number; quota: number };
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
}
