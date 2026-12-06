// VITE_BACKEND=local -> shared local gateway (MYGSIS local edition). Unset/base44 -> Base44 cloud (live app, unchanged).
export const IS_LOCAL = import.meta.env.VITE_BACKEND === 'local';
