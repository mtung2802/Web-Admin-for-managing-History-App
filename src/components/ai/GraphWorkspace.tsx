'use client';

import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowRight, DatabaseZap, Download, Loader2, LockKeyhole, Network,
  Pencil, RefreshCw, Save, Search, Trash2, X,
} from 'lucide-react';
import { adminDownload, adminFetch } from '@/lib/api/adminClient';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardTitle } from '@/components/ui/Card';

interface GraphSummary {
  labels: Array<{ label: string; count: number }>;
  relationships: Array<{ type: string; count: number }>;
  usage?: { totalTokens: number };
}
interface NodeRelation {
  elementId: string; type: string; direction: string; relatedId: string; relatedTitle: string;
}
interface GraphNode {
  elementId: string; id: string; labels: string[]; title: string;
  properties: Record<string, unknown>; editableProperties: string[]; relationships: NodeRelation[];
}
interface GraphEndpoint { elementId: string; id: string; labels: string[]; title: string }
interface GraphRelationship {
  elementId: string; type: string; properties: Record<string, unknown>;
  editableProperties: string[]; source: GraphEndpoint; target: GraphEndpoint;
}
interface LegacyPreview {
  nodeCount: number; chunkCount: number; entityCount: number;
  relationshipCount: number; canCleanup: boolean;
}
type GraphMode = 'all' | 'explorer' | 'relationships';
type StructureMode = 'nodes' | 'relationships';

export function GraphWorkspace({ mode = 'all' }: { mode?: GraphMode }) {
  const [summary, setSummary] = useState<GraphSummary>({ labels: [], relationships: [] });
  const [legacy, setLegacy] = useState<LegacyPreview>({ nodeCount: 0, chunkCount: 0, entityCount: 0, relationshipCount: 0, canCleanup: false });
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [relationships, setRelationships] = useState<GraphRelationship[]>([]);
  const [query, setQuery] = useState('');
  const [label, setLabel] = useState('');
  const [relationshipType, setRelationshipType] = useState('');
  const [structureFilter, setStructureFilter] = useState('');
  const [structureMode, setStructureMode] = useState<StructureMode>(mode === 'relationships' ? 'relationships' : 'nodes');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [mutationKey, setMutationKey] = useState('');
  const [includeEmbeddings, setIncludeEmbeddings] = useState(false);
  const [exportingComponent, setExportingComponent] = useState('');

  async function loadSummary() {
    setLoading(true); setError('');
    try {
      const [nextSummary, nextLegacy] = await Promise.all([
        adminFetch<GraphSummary>('/api/admin/ai/graph'),
        adminFetch<LegacyPreview>('/api/admin/ai/graph/legacy'),
      ]);
      setSummary(nextSummary); setLegacy(nextLegacy);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể đọc graph.');
    } finally { setLoading(false); }
  }
  useEffect(() => { void loadSummary(); }, []);

  async function search(event?: FormEvent) {
    event?.preventDefault(); setLoading(true); setError(''); setMessage('');
    try {
      if (structureMode === 'nodes') {
        const params = new URLSearchParams({ mode: 'search', query, label, limit: '60' });
        setNodes((await adminFetch<{ items: GraphNode[] }>(`/api/admin/ai/graph?${params}`)).items);
        setRelationships([]);
      } else {
        const params = new URLSearchParams({ mode: 'relationship-search', query, relationshipType, limit: '60' });
        setRelationships((await adminFetch<{ items: GraphRelationship[] }>(`/api/admin/ai/graph?${params}`)).items);
        setNodes([]);
      }
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Tìm graph thất bại.');
    } finally { setLoading(false); }
  }

  async function updateNode(node: GraphNode, property: string, value: unknown) {
    const key = `node:${node.elementId}:${property}`;
    setMutationKey(key); setError(''); setMessage('');
    try {
      const result = await adminFetch<{ item: Partial<GraphNode> }>(`/api/admin/ai/graph/nodes/${encodeURIComponent(node.elementId)}`, {
        method: 'PATCH', body: JSON.stringify({ property, value }),
      });
      setNodes((current) => current.map((item) => item.elementId === node.elementId
        ? { ...item, ...result.item, relationships: item.relationships } : item));
      setMessage(`Đã cập nhật ${property} của node “${result.item.title ?? node.title}”.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Không thể cập nhật node.');
      throw updateError;
    } finally { setMutationKey(''); }
  }

  async function deleteNode(node: GraphNode) {
    const confirmation = `DELETE_NODE:${node.elementId}`;
    if (window.prompt(`Xóa node “${node.title || node.id}” sẽ xóa vĩnh viễn node và tất cả quan hệ liền kề.\n\nNhập chính xác:\n${confirmation}`) !== confirmation) return;
    setMutationKey(`node:${node.elementId}:delete`); setError(''); setMessage('');
    try {
      const result = await adminFetch<{ deleted: { relationshipCount?: number } }>(`/api/admin/ai/graph/nodes/${encodeURIComponent(node.elementId)}`, {
        method: 'DELETE', body: JSON.stringify({ confirmation }),
      });
      setNodes((current) => current.filter((item) => item.elementId !== node.elementId));
      setMessage(`Đã xóa node “${node.title || node.id}” và ${result.deleted.relationshipCount ?? 0} quan hệ liền kề.`);
      await loadSummary();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Không thể xóa node.');
    } finally { setMutationKey(''); }
  }

  async function updateRelationship(item: GraphRelationship, property: string, value: unknown) {
    const key = `relationship:${item.elementId}:${property}`;
    setMutationKey(key); setError(''); setMessage('');
    try {
      const result = await adminFetch<{ item: GraphRelationship }>(`/api/admin/ai/graph/relationships/${encodeURIComponent(item.elementId)}`, {
        method: 'PATCH', body: JSON.stringify({ property, value }),
      });
      setRelationships((current) => current.map((relation) => relation.elementId === item.elementId ? result.item : relation));
      setMessage(`Đã cập nhật ${property} của quan hệ ${item.type}.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Không thể cập nhật quan hệ.');
      throw updateError;
    } finally { setMutationKey(''); }
  }

  async function deleteRelationship(item: GraphRelationship) {
    const confirmation = `DELETE_RELATIONSHIP:${item.elementId}`;
    if (window.prompt(`Xóa vĩnh viễn quan hệ ${item.type} từ “${item.source.title}” đến “${item.target.title}”.\n\nNhập chính xác:\n${confirmation}`) !== confirmation) return;
    setMutationKey(`relationship:${item.elementId}:delete`); setError(''); setMessage('');
    try {
      await adminFetch(`/api/admin/ai/graph/relationships/${encodeURIComponent(item.elementId)}`, {
        method: 'DELETE', body: JSON.stringify({ confirmation }),
      });
      setRelationships((current) => current.filter((relation) => relation.elementId !== item.elementId));
      setMessage(`Đã xóa quan hệ ${item.type}.`); await loadSummary();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Không thể xóa quan hệ.');
    } finally { setMutationKey(''); }
  }

  async function cleanupLegacy() {
    const confirmation = window.prompt('Thao tác này xóa vĩnh viễn toàn bộ node và quan hệ của pipeline cũ. Nhập DELETE_LEGACY_GRAPH để xác nhận.');
    if (confirmation !== 'DELETE_LEGACY_GRAPH') return;
    setLoading(true); setError(''); setMessage('');
    try {
      await adminFetch('/api/admin/ai/graph/legacy', { method: 'POST', body: JSON.stringify({ confirmation }) });
      setMessage('Đã xóa dữ liệu graph legacy. Pipeline PDF mới được giữ nguyên.'); await loadSummary();
    } catch (cleanupError) {
      setError(cleanupError instanceof Error ? cleanupError.message : 'Dọn graph legacy thất bại.');
    } finally { setLoading(false); }
  }

  async function exportComponent(componentType: 'node' | 'relationship', name: string) {
    const exportKey = `${componentType}:${name}`;
    setExportingComponent(exportKey); setError(''); setMessage('');
    try {
      const params = new URLSearchParams({ componentType, name, includeEmbeddings: String(includeEmbeddings) });
      const { blob, filename } = await adminDownload(`/api/admin/ai/graph/export?${params}`);
      const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
      anchor.href = url; anchor.download = filename ?? `neo4j-${componentType}-${name}.json`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
      setMessage(`Đã xuất JSON cho ${componentType === 'node' ? 'loại node' : 'quan hệ'} ${name}.`);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Xuất graph thất bại.');
    } finally { setExportingComponent(''); }
  }

  const nodeCount = summary.labels.reduce((total, item) => total + item.count, 0);
  const relationCount = summary.relationships.reduce((total, item) => total + item.count, 0);
  const structureItems = (structureMode === 'relationships'
    ? summary.relationships.map((item) => ({ name: item.type, count: item.count }))
    : summary.labels.map((item) => ({ name: item.label, count: item.count })))
    .filter((item) => item.name.toLocaleLowerCase('vi').includes(structureFilter.trim().toLocaleLowerCase('vi')));

  return <div>
    <div className="grid gap-4 md:grid-cols-4">
      <Metric icon={DatabaseZap} label="Tổng nodes PDF" value={nodeCount} />
      <Metric icon={Network} label="Quan hệ" value={relationCount} />
      <Metric icon={RefreshCw} label="Loại node" value={summary.labels.length} />
      <Metric icon={DatabaseZap} label="Token index" value={summary.usage?.totalTokens ?? 0} />
    </div>
    {error ? <p className="mt-4 rounded-lg bg-flag/10 p-3 text-sm font-semibold text-flag">{error}</p> : null}
    {message ? <p className="mt-4 rounded-lg bg-emerald-600/10 p-3 text-sm font-semibold text-emerald-700">{message}</p> : null}
    {(legacy.nodeCount || legacy.relationshipCount) ? <Card className="mt-5 border-amber-300 bg-amber-50/70">
      <CardTitle>Dữ liệu pipeline cũ đang được ẩn</CardTitle>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-600">Neo4j còn {legacy.nodeCount.toLocaleString('vi-VN')} node legacy, gồm {legacy.chunkCount.toLocaleString('vi-VN')} Chunk và {legacy.entityCount.toLocaleString('vi-VN')} Entity; ngoài ra có {legacy.relationshipCount.toLocaleString('vi-VN')} quan hệ legacy.</p>
      {legacy.canCleanup ? <Button className="mt-5" variant="danger" onClick={() => void cleanupLegacy()} disabled={loading}><Trash2 className="h-4 w-4" /> Xóa pipeline cũ</Button> : <p className="mt-4 text-xs font-semibold text-amber-800">Chỉ super_admin có quyền xóa dữ liệu legacy.</p>}
    </Card> : null}
    <div className="mt-5 grid gap-5 xl:grid-cols-[0.72fr_1.28fr]">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>Cấu trúc graph</CardTitle>
          {mode === 'all' ? <div className="flex rounded-lg border border-[var(--border)] bg-white/55 p-1">
            {(['nodes', 'relationships'] as const).map((item) => <button key={item} type="button" onClick={() => { setStructureMode(item); setQuery(''); setError(''); setMessage(''); }} className={`rounded-md px-3 py-1.5 text-xs font-bold ${structureMode === item ? 'bg-charcoal text-ivory' : 'text-stone-600'}`}>{item === 'nodes' ? 'Loại node' : 'Quan hệ'}</button>)}
          </div> : null}
        </div>
        <input value={structureFilter} onChange={(event) => setStructureFilter(event.target.value)} className={`${inputClass} mt-4 w-full`} placeholder={structureMode === 'nodes' ? 'Lọc loại node...' : 'Lọc tên quan hệ...'} />
        <label className="mt-4 flex items-start gap-2 rounded-lg bg-black/[0.035] px-3 py-2.5 text-xs text-stone-600"><input type="checkbox" checked={includeEmbeddings} onChange={(event) => setIncludeEmbeddings(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#B8860B]" /><span><strong className="text-charcoal">Kèm vector embedding</strong><br />Chỉ bật khi cần sao lưu vector.</span></label>
        <div className="mt-4 grid max-h-[720px] gap-2 overflow-auto pr-1">{structureItems.map((item) => {
          const componentType = structureMode === 'nodes' ? 'node' : 'relationship'; const exportKey = `${componentType}:${item.name}`;
          return <div key={item.name} className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-white/55 p-1.5 hover:bg-white">
            <button type="button" onClick={() => structureMode === 'nodes' ? setLabel(item.name) : setRelationshipType(item.name)} className="flex min-w-0 flex-1 items-center justify-between gap-3 px-2 py-1.5 text-left"><span className="break-words font-bold text-charcoal">{item.name}</span><Badge tone="gold">{item.count.toLocaleString('vi-VN')}</Badge></button>
            <button type="button" onClick={() => void exportComponent(componentType, item.name)} disabled={Boolean(exportingComponent)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-bronze hover:bg-gold/15 disabled:opacity-50" aria-label={`Xuất ${item.name}`}>{exportingComponent === exportKey ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}</button>
          </div>;
        })}</div>
      </Card>
      <Card>
        <CardTitle>{structureMode === 'nodes' ? 'Tìm và quản lý node' : 'Tìm và quản lý quan hệ'}</CardTitle>
        <p className="mt-1 text-xs leading-5 text-stone-500">Sửa từng value theo JSON. Khóa nhận dạng và thuộc tính hệ thống được bảo vệ.</p>
        <form onSubmit={search} className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto]">
          {structureMode === 'nodes' ? <select value={label} onChange={(event) => setLabel(event.target.value)} className={inputClass}><option value="">Mọi loại node</option>{summary.labels.map((item) => <option key={item.label}>{item.label}</option>)}</select>
            : <select value={relationshipType} onChange={(event) => setRelationshipType(event.target.value)} className={inputClass}><option value="">Mọi loại quan hệ</option>{summary.relationships.map((item) => <option key={item.type}>{item.type}</option>)}</select>}
          <input value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass} placeholder={structureMode === 'nodes' ? 'Tên nguồn, chunk hoặc thực thể...' : 'Loại quan hệ, node đầu hoặc node cuối...'} />
          <Button disabled={loading}><Search className="h-4 w-4" /> Tìm</Button>
        </form>
        <div className="mt-4 grid max-h-[720px] gap-3 overflow-auto pr-1">
          {structureMode === 'nodes' ? nodes.map((node) => <NodeCard key={node.elementId} node={node} mutationKey={mutationKey} onUpdate={updateNode} onDelete={deleteNode} />)
            : relationships.map((item) => <RelationshipCard key={item.elementId} item={item} mutationKey={mutationKey} onUpdate={updateRelationship} onDelete={deleteRelationship} />)}
          {structureMode === 'nodes' && !nodes.length ? <EmptySearch text="Nhập từ khóa hoặc chọn loại node rồi bấm Tìm." /> : null}
          {structureMode === 'relationships' && !relationships.length ? <EmptySearch text="Nhập từ khóa hoặc chọn loại quan hệ rồi bấm Tìm." /> : null}
        </div>
      </Card>
    </div>
  </div>;
}

function NodeCard({ node, mutationKey, onUpdate, onDelete }: {
  node: GraphNode; mutationKey: string;
  onUpdate: (node: GraphNode, property: string, value: unknown) => Promise<void>;
  onDelete: (node: GraphNode) => Promise<void>;
}) {
  return <details className="rounded-lg border border-[var(--border)] bg-white/55 p-4 open:bg-white/75">
    <summary className="cursor-pointer list-none"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="break-words font-black text-charcoal">{node.title || node.id}</p><p className="mt-1 break-all text-xs text-stone-500">{node.id}</p></div><Badge tone="neutral" className="shrink-0">{node.labels.join(', ')}</Badge></div></summary>
    <div className="mt-4 border-t border-[var(--border)] pt-3">
      <PropertyEditor properties={node.properties} editableProperties={node.editableProperties} mutationKeyPrefix={`node:${node.elementId}`} activeMutationKey={mutationKey} onSave={(property, value) => onUpdate(node, property, value)} />
      {node.relationships.length ? <div className="mt-4"><p className="text-xs font-black uppercase tracking-wide text-stone-500">Quan hệ liên kết</p><div className="mt-2 grid gap-2">{node.relationships.map((relation) => <p key={relation.elementId} className="rounded-md bg-black/[0.035] px-3 py-2 text-xs"><strong>{relation.direction === 'out' ? '→' : '←'} {relation.type}</strong> · {relation.relatedTitle || relation.relatedId}</p>)}</div></div> : null}
      <DeleteRow id={node.elementId} busy={mutationKey === `node:${node.elementId}:delete`} disabled={Boolean(mutationKey)} label="Xóa node" onDelete={() => onDelete(node)} />
    </div>
  </details>;
}

function RelationshipCard({ item, mutationKey, onUpdate, onDelete }: {
  item: GraphRelationship; mutationKey: string;
  onUpdate: (item: GraphRelationship, property: string, value: unknown) => Promise<void>;
  onDelete: (item: GraphRelationship) => Promise<void>;
}) {
  return <details className="rounded-lg border border-[var(--border)] bg-white/55 p-4 open:bg-white/75">
    <summary className="cursor-pointer list-none"><div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="break-words font-black text-charcoal">{item.source.title}</p><div className="my-1 flex items-center gap-2 text-xs font-bold text-bronze"><ArrowRight className="h-3.5 w-3.5" /> {item.type}</div><p className="break-words font-black text-charcoal">{item.target.title}</p></div><Badge tone="gold" className="shrink-0">Quan hệ</Badge></div></summary>
    <div className="mt-4 border-t border-[var(--border)] pt-3">
      <PropertyEditor properties={item.properties} editableProperties={item.editableProperties} mutationKeyPrefix={`relationship:${item.elementId}`} activeMutationKey={mutationKey} onSave={(property, value) => onUpdate(item, property, value)} />
      <DeleteRow id={item.elementId} busy={mutationKey === `relationship:${item.elementId}:delete`} disabled={Boolean(mutationKey)} label="Xóa quan hệ" onDelete={() => onDelete(item)} />
    </div>
  </details>;
}

function PropertyEditor({ properties, editableProperties, mutationKeyPrefix, activeMutationKey, onSave }: {
  properties: Record<string, unknown>; editableProperties: string[]; mutationKeyPrefix: string;
  activeMutationKey: string; onSave: (property: string, value: unknown) => Promise<void>;
}) {
  const [editingProperty, setEditingProperty] = useState('');
  const [draft, setDraft] = useState('');
  const [validationError, setValidationError] = useState('');
  const names = Object.keys(properties).sort((a, b) => a.localeCompare(b));
  async function save(property: string) {
    let value: unknown;
    try { value = JSON.parse(draft); } catch { setValidationError('Giá trị chưa đúng JSON. Chuỗi phải nằm trong dấu ngoặc kép.'); return; }
    setValidationError('');
    try { await onSave(property, value); setEditingProperty(''); setDraft(''); } catch { /* API error stays visible above. */ }
  }
  if (!names.length) return <p className="rounded-lg bg-black/[0.035] p-3 text-sm text-stone-500">Mục này chưa có thuộc tính key-value.</p>;
  return <div><div className="mb-2 flex items-center justify-between gap-3"><p className="text-xs font-black uppercase tracking-wide text-stone-500">Thuộc tính JSON</p><p className="text-xs text-stone-500">{editableProperties.length}/{names.length} có thể sửa</p></div>
    <div className="overflow-hidden rounded-lg border border-[var(--border)]">{names.map((property) => {
      const editable = editableProperties.includes(property); const editing = editingProperty === property;
      const key = `${mutationKeyPrefix}:${property}`; const saving = activeMutationKey === key;
      return <div key={property} className="border-b border-[var(--border)] bg-white/55 p-3 last:border-b-0">
        <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><code className="font-bold text-charcoal">{property}</code><Badge tone="neutral">{valueType(properties[property])}</Badge>{!editable ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-400"><LockKeyhole className="h-3.5 w-3.5" /> Đã khóa</span> : null}</div>{!editing ? <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-all text-xs leading-5 text-stone-600">{formatJsonValue(properties[property])}</pre> : null}</div>
          {editable && !editing ? <button type="button" onClick={() => { setEditingProperty(property); setDraft(formatJsonValue(properties[property])); setValidationError(''); }} disabled={Boolean(activeMutationKey)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-bronze hover:bg-gold/10 disabled:opacity-50" aria-label={`Sửa ${property}`}><Pencil className="h-3.5 w-3.5" /></button> : null}
        </div>
        {editing ? <div className="mt-3"><textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={Math.min(10, Math.max(3, draft.split('\n').length))} className="w-full rounded-lg border border-bronze/50 bg-white p-3 font-mono text-xs leading-5 text-charcoal outline-none focus:border-bronze" spellCheck={false} /><p className="mt-1 text-xs text-stone-500">Ví dụ: <code>&quot;Hồ Chí Minh&quot;</code>, <code>1954</code>, <code>true</code> hoặc <code>[&quot;a&quot;, &quot;b&quot;]</code>.</p>{validationError ? <p className="mt-2 text-xs font-semibold text-flag">{validationError}</p> : null}<div className="mt-3 flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => { setEditingProperty(''); setValidationError(''); }} disabled={saving}><X className="h-4 w-4" /> Hủy</Button><Button type="button" onClick={() => void save(property)} disabled={Boolean(activeMutationKey)}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Lưu value</Button></div></div> : null}
      </div>;
    })}</div>
  </div>;
}

function DeleteRow({ id, busy, disabled, label, onDelete }: { id: string; busy: boolean; disabled: boolean; label: string; onDelete: () => Promise<void> }) {
  return <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4"><p className="text-xs text-stone-500">Element ID: <span className="break-all font-mono">{id}</span></p><Button type="button" variant="danger" className="shrink-0" disabled={disabled} onClick={() => void onDelete()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} {label}</Button></div>;
}
function EmptySearch({ text }: { text: string }) { return <p className="py-10 text-center text-sm text-stone-500">{text}</p>; }
function valueType(value: unknown) { return Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value; }
function formatJsonValue(value: unknown) { return JSON.stringify(value, null, 2) ?? String(value); }
const inputClass = 'h-11 rounded-lg border border-[var(--border)] bg-white px-3 text-sm text-charcoal outline-none focus:border-bronze';
function Metric({ icon: Icon, label, value }: { icon: typeof Network; label: string; value: number }) { return <Card className="flex items-center justify-between"><div><p className="text-xs font-black uppercase text-stone-500">{label}</p><p className="mt-1 text-3xl font-black text-charcoal">{value.toLocaleString('vi-VN')}</p></div><Icon className="h-7 w-7 text-bronze" /></Card>; }
