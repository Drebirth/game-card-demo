/** @type {import('tailwindcss').Config} */
export default {
    content: ['./index.html', './src/**/*.{ts,tsx}'],
    theme: {
        extend: {
            colors: {
                ground: '#070b14',
                surface: '#101728',
                'surface-slot': '#0b1120',
                'surface-elevated': '#162036',
                'on-surface': '#f1f5f9',
                'on-surface-muted': '#94a3b8',
                outline: '#334155',
                'outline-subtle': '#1e293b',
                primary: '#06b6d4',
                'primary-bright': '#38bdf8',
                'primary-deep': '#0284c7',
                'primary-container': '#082f49',
                secondary: '#f59e0b',
                'secondary-deep': '#d97706',
                'secondary-container': '#451a03',
                tertiary: '#d946ef',
                'tertiary-purple': '#a855f7',
                'tertiary-container': '#3b0764',
                success: '#22c55e',
                danger: '#ef4444',
                warning: '#fbbf24'
            },
            fontFamily: {
                sans: ['Inter', 'sans-serif'],
                mono: ['"Chivo Mono"', 'monospace']
            }
        }
    },
    plugins: []
};
