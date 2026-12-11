import type { Role } from '@/lib/database.types';
const TONE: Record<Role, string> = { owner: 'bg-brand-soft text-brand', technician: 'bg-amber-100 text-amber-800', viewer: 'bg-slate-100 text-slate-700' };
export const RoleBadge = ({ role, label }: { role: Role; label: string }) => <span className={`badge ${TONE[role]}`}>{label}</span>;
