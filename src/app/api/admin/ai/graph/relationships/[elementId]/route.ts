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
      item: { type?: string };
      beforeValue: unknown;
    }>(`/v1/admin/graph/relationships/${encodeURIComponent(elementId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await writeAuditLog({
      actor,
      action: 'update',
      entityType: 'graph_relationship',
      entityPath: `neo4j/relationship/${elementId}`,
      entityTitle: result.item.type ?? elementId,
      before: { property: payload.property, value: result.beforeValue },
      after: { property: payload.property, value: payload.value },
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Không thể cập nhật quan hệ.' },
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
      deleted: { type?: string; sourceTitle?: string; targetTitle?: string };
    }>(`/v1/admin/graph/relationships/${encodeURIComponent(elementId)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await writeAuditLog({
      actor,
      action: 'permanent_delete',
      entityType: 'graph_relationship',
      entityPath: `neo4j/relationship/${elementId}`,
      entityTitle: result.deleted.type ?? elementId,
      before: result.deleted,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Không thể xóa quan hệ.' },
      { status: 400 },
    );
  }
}
