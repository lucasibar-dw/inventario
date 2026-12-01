import { useState, useMemo } from 'react';
import { useGetPartnersQuery, useCreatePartnerMutation, useUpdatePartnerMutation, useDeletePartnerMutation } from '../../features/config/partners/api/partners.api';
import { PageHeader, Card, Btn, Input, Select, Modal, Table, Badge, SearchBar } from '../../shared/ui';
import { matchesSearch } from '../../shared/utils/search';

const TYPES = [
    { value: 'SUPPLIER', label: '📦 Proveedor' },
    { value: 'CLIENT', label: '🤝 Cliente' },
    { value: 'BOTH', label: '🔄 Ambos' },
];
const ORIGENES = [
    { value: 'NACIONAL', label: '🇦🇷 Nacional' },
    { value: 'TEMPORAL', label: '🌐 Importación Temporal' },
];
const TYPE_COLORS: Record<string, string> = { SUPPLIER: '#a5b4fc', CLIENT: '#34d399', BOTH: '#fbbf24' };
const ORIGEN_COLORS: Record<string, string> = { NACIONAL: '#94a3b8', TEMPORAL: '#38bdf8' };
const emptyForm = () => ({ name: '', type: 'BOTH', origen: 'NACIONAL', taxId: '', email: '', phone: '', address: '' });

export default function SociosPage() {
    const [q, setQ] = useState('');
    const [filterType, setFilterType] = useState('');
    const [filterOrigen, setFilterOrigen] = useState('');
    const { data: partners = [], isLoading } = useGetPartnersQuery({});

    const filteredPartners = useMemo(() => {
        const queryNoHyphens = q.replace(/-/g, '');
        return partners.filter((p: any) => {
            const matchesType = !filterType || p.type === filterType || (p.type === 'BOTH' && (filterType === 'SUPPLIER' || filterType === 'CLIENT'));
            if (!matchesType) return false;
            const pOrigen = p.origen || 'NACIONAL';
            if (filterOrigen && pOrigen !== filterOrigen) return false;
            if (!q.trim()) return true;
            const strippedTaxId = p.taxId ? String(p.taxId).replace(/[-\s]/g, '') : '';
            return (
                matchesSearch(q, p.name, p.taxId, strippedTaxId, p.email, p.phone, p.address, pOrigen) ||
                (queryNoHyphens !== q && matchesSearch(queryNoHyphens, p.name, p.taxId, strippedTaxId, p.email, p.phone, p.address, pOrigen))
            );
        });
    }, [partners, q, filterType, filterOrigen]);
    const [createPartner] = useCreatePartnerMutation();
    const [updatePartner] = useUpdatePartnerMutation();
    const [deletePartner] = useDeletePartnerMutation();

    const [modal, setModal] = useState<'create' | 'edit' | null>(null);
    const [editTarget, setEditTarget] = useState<any>(null);
    const [form, setForm] = useState(emptyForm());
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const openCreate = () => { setForm(emptyForm()); setEditTarget(null); setModal('create'); };
    const openEdit = (p: any) => {
        setForm({
            name: p.name,
            type: p.type,
            origen: p.origen || 'NACIONAL',
            taxId: p.taxId ?? '',
            email: p.email ?? '',
            phone: p.phone ?? '',
            address: p.address ?? '',
        });
        setEditTarget(p);
        setModal('edit');
    };

    const save = async () => {
        if (!form.name.trim()) return setError('El nombre es obligatorio');
        setSaving(true); setError('');
        try {
            if (modal === 'edit') await updatePartner({ id: editTarget.id, data: form }).unwrap();
            else await createPartner(form).unwrap();
            alert('Socio guardado con éxito');
            setModal(null);
        } catch (e: any) { 
            console.error("Error saving partner:", e);
            setError(e?.data?.message || e?.message || 'Error al guardar'); 
        } finally {
            setSaving(false);
        }
    };

    return (
        <div style={{ padding: '24px' }}>
            <PageHeader title="Proveedores y Clientes" subtitle="Gestión de socios comerciales">
                <Select value={filterType} onChange={setFilterType}
                    options={[{ value: '', label: 'Todos los tipos' }, ...TYPES]}
                    style={{ width: '160px' }} />
                <Select value={filterOrigen} onChange={setFilterOrigen}
                    options={[{ value: '', label: 'Todos los orígenes' }, ...ORIGENES]}
                    style={{ width: '185px' }} />
                <SearchBar value={q} onChange={setQ} />
                <Btn onClick={openCreate}>+ Socio</Btn>
            </PageHeader>

            <Card>
                <Table
                    loading={isLoading}
                    cols={['Nombre', 'Tipo', 'Origen', 'CUIT/CUIL', 'Email', 'Teléfono', '']}
                    rows={filteredPartners.map((p: any) => {
                        const orig = p.origen || 'NACIONAL';
                        return [
                            <span style={{ color: 'var(--text-secondary, #d1d5db)', fontWeight: 600 }}>{p.name}</span>,
                            <Badge color={TYPE_COLORS[p.type]}>{TYPES.find(t => t.value === p.type)?.label ?? p.type}</Badge>,
                            <Badge color={ORIGEN_COLORS[orig] || '#94a3b8'}>{orig === 'TEMPORAL' ? '🌐 Temporal' : '🇦🇷 Nacional'}</Badge>,
                            p.taxId ?? '—',
                            p.email ?? '—',
                            p.phone ?? '—',
                            <div style={{ display: 'flex', gap: '4px' }}>
                                <Btn small variant="secondary" onClick={() => openEdit(p)}>✏️</Btn>
                                <Btn small variant="danger" onClick={() => { if (window.confirm('¿Eliminar este socio?')) deletePartner(p.id); }}>🗑</Btn>
                            </div>,
                        ];
                    })}
                />
            </Card>

            {modal && (
                <Modal title={modal === 'edit' ? 'Editar Socio' : 'Nuevo Socio'} onClose={() => setModal(null)}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <Input label="Nombre / Razón Social" value={form.name} onChange={v => setForm(p => ({ ...p, name: v }))} />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <Select label="Tipo" value={form.type} onChange={v => setForm(p => ({ ...p, type: v }))} options={TYPES} />
                            <Select label="Origen / Régimen" value={form.origen} onChange={v => setForm(p => ({ ...p, origen: v }))} options={ORIGENES} />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <Input label="CUIT / CUIL" value={form.taxId} onChange={v => setForm(p => ({ ...p, taxId: v }))} />
                            <Input label="Email" type="email" value={form.email} onChange={v => setForm(p => ({ ...p, email: v }))} />
                            <Input label="Teléfono" value={form.phone} onChange={v => setForm(p => ({ ...p, phone: v }))} />
                            <Input label="Dirección" value={form.address} onChange={v => setForm(p => ({ ...p, address: v }))} />
                        </div>
                        {error && <p style={{ color: '#f87171' }}>{error}</p>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <Btn variant="secondary" onClick={() => setModal(null)}>Cancelar</Btn>
                            <Btn onClick={save} disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Btn>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
