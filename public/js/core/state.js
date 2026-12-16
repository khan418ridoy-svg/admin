export const state = { user: null, loginError: '', lowStock: 5 };
export const isAdmin = () => state.user?.role === 'admin';
