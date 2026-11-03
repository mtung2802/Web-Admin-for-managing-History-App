import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { fetchAiAdmin } from '@/lib/ai/backend';
import { writeAuditLog } from '@/lib/audit/auditLogger';
import { requireAdmin } from '@/lib/auth/requireAdmin';

const updateSchema = z.object({
  property: z.string().min(1).max(80),
  value: z.unknown(),
});

type RouteContext = { params: Promise<{ elementId: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const actor = await requireAdmin(['super_admin', 'content_admin', 'ai_admin']);
    const { elementId } = await params;
    const payload = updateSchema.parse(await request.json());
    const result = await fetchAiAdmin<{
      item: { title?: string; labels?: string[]; properties?: Record<string, unknown> };
      beforeValue: unknown;
    }>(`/v1/admin/graph/nodes/${encodeURIComponent(elementId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await writeAuditLog({
      actor,
      action: 'update',
      entityType: 'graph_node',
      entityPath: `neo4j/node/${elementId}`,
      entityTitle: result.item.title ?? elementId,
      before: { property: payload.property, value: result.beforeValue },
      after: { property: payload.property, value: payload.value },
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Không thể cập nhật node.' },
      { status: 400 },
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const actor = await requireAdmin(['super_admin', 'content_admin', 'ai_admin']);
    const { elementId } = await params;
    const payload = z.object({ confirmation: z.string() }).parse(await request.json());
    const result = await fetchAiAdmin<{
      deleted: { title?: string; labels?: string[]; relationshipCount?: number };
    }>(`/v1/admin/graph/nodes/${encodeURIComponent(elementId)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await writeAuditLog({
      actor,
      action: 'permanent_delete',
      entityType: 'graph_node',
      entityPath: `neo4j/node/${elementId}`,
      entityTitle: result.deleted.title ?? elementId,
      before: result.deleted,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Không thể xóa node.' },
      { status: 400 },
    );
  }
}
