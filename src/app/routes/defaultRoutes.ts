export interface DefaultRouteOption {
    path: string;
    label: string;
    group: string;
    adminOnly?: boolean;
    requiredSectors?: string[];
}

export const DEFAULT_ROUTE_OPTIONS: DefaultRouteOption[] = [
    // Depósito
    { path: '/deposito/centro-comando', label: 'Depósito — Centro de Comando', group: 'Depósito', requiredSectors: ['DEPOSITO'] },
    { path: '/deposito/dashboard', label: 'Depósito — Dashboard', group: 'Depósito', requiredSectors: ['DEPOSITO'] },
    { path: '/deposito/tareas', label: 'Depósito — Tareas y Pedidos', group: 'Depósito', requiredSectors: ['DEPOSITO'] },
    { path: '/deposito/programacion', label: 'Depósito — Planificación Semanal', group: 'Depósito', requiredSectors: ['DEPOSITO'] },
    { path: '/stock', label: 'Depósito — Stock', group: 'Depósito', requiredSectors: ['DEPOSITO'] },
    { path: '/deposito/picking', label: 'Depósito — Picking de Hilados', group: 'Depósito', requiredSectors: ['DEPOSITO'] },

    // Administración
    { path: '/admin/dashboard', label: 'Administración — Dashboard', group: 'Administración', adminOnly: true },
    { path: '/admin/auditoria', label: 'Administración — Auditoría', group: 'Administración', adminOnly: true },
    { path: '/users', label: 'Administración — Usuarios', group: 'Administración', adminOnly: true },

    // Mantenimiento
    { path: '/mantenimiento/dashboard', label: 'Mantenimiento — Dashboard', group: 'Mantenimiento', requiredSectors: ['MANTENIMIENTO'] },
    { path: '/mantenimiento/monitoreo', label: 'Mantenimiento — Monitoreo Vivo', group: 'Mantenimiento', requiredSectors: ['MANTENIMIENTO'] },
    { path: '/mantenimiento/disponibilidad', label: 'Mantenimiento — Disponibilidad', group: 'Mantenimiento', requiredSectors: ['MANTENIMIENTO'] },

    // Producción
    { path: '/produccion/planificacion', label: 'Producción — Carga del Día', group: 'Producción', requiredSectors: ['PRODUCCION'] },
    { path: '/produccion/dashboard', label: 'Producción — Dashboard', group: 'Producción', requiredSectors: ['PRODUCCION'] },
    { path: '/produccion/programacion-gantt', label: 'Producción — Programación Gantt', group: 'Producción', requiredSectors: ['PRODUCCION'] },
    { path: '/produccion/pedidos', label: 'Producción — Pedidos y Artículos', group: 'Producción', requiredSectors: ['PRODUCCION'] },

    // Compras
    { path: '/compras/dashboard', label: 'Compras — Dashboard', group: 'Compras', requiredSectors: ['COMPRAS'] },
    { path: '/compras/materiales-criticos', label: 'Compras — Materiales Críticos', group: 'Compras', requiredSectors: ['COMPRAS'] },
    { path: '/compras/ordenes-compra', label: 'Compras — Órdenes de Compra', group: 'Compras', requiredSectors: ['COMPRAS'] },

    // Calidad
    { path: '/calidad/cuarentena', label: 'Calidad — Cuarentena', group: 'Calidad', requiredSectors: ['CALIDAD'] },

    // Desarrollo
    { path: '/desarrollo/articulos', label: 'Desarrollo — Catálogo de Artículos', group: 'Desarrollo', requiredSectors: ['DESARROLLO', 'PRODUCCION'] },

    // Importaciones
    { path: '/importaciones/remitos', label: 'Importaciones — Remitos', group: 'Importaciones', requiredSectors: ['IMPORTACIONES'] },

    // Otros sectores
    { path: '/ventas/dashboard', label: 'Ventas — Dashboard', group: 'Ventas', requiredSectors: ['VENTAS'] },
    { path: '/finanzas/dashboard', label: 'Finanzas — Dashboard', group: 'Finanzas', requiredSectors: ['FINANZAS'] },
    { path: '/rrhh/dashboard', label: 'RRHH — Dashboard', group: 'RRHH', requiredSectors: ['RRHH'] },
];

export interface RouteUserLike {
    role?: string;
    sector?: string | null;
    sectors?: string[];
    defaultRoute?: string | null;
}

export function extractUserSectors(sector?: string | null, sectors?: string[]): string[] {
    if (sectors && sectors.length > 0) {
        return sectors.map((s) => s.trim().toUpperCase()).filter(Boolean);
    }
    if (sector) {
        return sector
            .split(/[,;|]/)
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean);
    }
    return [];
}

export function getAccessibleDefaultRoutes(
    role?: string,
    sectors: string[] = []
): DefaultRouteOption[] {
    const r = role?.toUpperCase();
    if (r === 'ADMIN') return DEFAULT_ROUTE_OPTIONS;

    const normalizedSectors = sectors.map((s) => s.toUpperCase());
    return DEFAULT_ROUTE_OPTIONS.filter((opt) => {
        if (opt.adminOnly) return false;
        if (!opt.requiredSectors || opt.requiredSectors.length === 0) return true;
        return opt.requiredSectors.some((sec) => normalizedSectors.includes(sec));
    });
}

export function isDefaultRouteAccessible(
    route: string | null | undefined,
    role?: string,
    sectors: string[] = []
): route is string {
    if (!route || typeof route !== 'string') return false;
    const trimmed = route.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed === '/' || trimmed === '/login') {
        return false;
    }

    const r = role?.toUpperCase();
    if (r === 'ADMIN') return true;

    const known = DEFAULT_ROUTE_OPTIONS.find((opt) => opt.path === trimmed);
    if (!known) return true;
    if (known.adminOnly) return false;
    if (!known.requiredSectors || known.requiredSectors.length === 0) return true;

    const normalizedSectors = sectors.map((s) => s.toUpperCase());
    return known.requiredSectors.some((sec) => normalizedSectors.includes(sec));
}

export function getDefaultRouteLabel(route?: string | null): string {
    if (!route) return 'Automática';
    const found = DEFAULT_ROUTE_OPTIONS.find((opt) => opt.path === route);
    return found ? found.label : route;
}

const REMOVED_MAINTENANCE_ROUTES = new Set([
    '/mantenimiento/pendientes',
    '/mantenimiento/buscador',
    '/mantenimiento/informe-turnos',
    '/mantenimiento/informe-cambios',
    '/mantenimiento/kpi/disponibilidad',
    '/mantenimiento/kpi/disponibilidad-v2',
]);

const REMOVED_PRODUCCION_ROUTES = new Set([
    '/produccion/cambios',
    '/produccion/historial-cambios',
    '/produccion/informe-cambios',
]);

export function resolveUserHome(
    user?: RouteUserLike | null,
    mode: 'login' | 'root' = 'root'
): string {
    const role = user?.role?.toUpperCase();
    const secList = extractUserSectors(user?.sector, user?.sectors);

    const savedRoute = user?.defaultRoute?.trim();
    if (savedRoute && REMOVED_MAINTENANCE_ROUTES.has(savedRoute)) {
        return '/mantenimiento/dashboard';
    }
    if (savedRoute && !REMOVED_PRODUCCION_ROUTES.has(savedRoute) && isDefaultRouteAccessible(savedRoute, role, secList)) {
        return savedRoute;
    }

    if (mode === 'login') {
        if (role === 'COMPRAS') return '/compras/dashboard';
        if (role === 'ADMIN') return '/mantenimiento/dashboard';
        if (role === 'OPERATOR' || role === 'SUPERVISOR') return '/deposito/dashboard';
        return '/deposito/dashboard';
    }

    if (role === 'ADMIN') return '/admin/dashboard';

    if (secList.includes('PRODUCCION')) return '/produccion/planificacion';
    if (secList.includes('COMPRAS')) return '/compras/dashboard';
    if (secList.includes('IMPORTACIONES')) return '/importaciones/remitos';
    if (secList.includes('DEPOSITO')) return '/deposito/dashboard';
    if (secList.includes('DESARROLLO')) return '/desarrollo/articulos';
    if (secList.includes('VENTAS')) return '/ventas/dashboard';
    if (secList.includes('MANTENIMIENTO')) return '/mantenimiento/dashboard';
    if (secList.includes('CALIDAD')) return '/calidad/cuarentena';
    if (secList.includes('FINANZAS')) return '/finanzas/dashboard';
    if (secList.includes('RRHH')) return '/rrhh/dashboard';

    return '/deposito/dashboard';
}
