/** A theme colour role, read from the --theme-<name> CSS variable */
const role = (name) => `rgb(var(--theme-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
	darkMode: ["class"],
	content: [
		'./pages/**/*.{ts,tsx}',
		'./components/**/*.{ts,tsx}',
		'./app/**/*.{ts,tsx}',
		'./src/**/*.{ts,tsx}',
		// Classes used by the extensions module (see vite.config.ts)
		...(process.env.HEDON_EXTENSIONS
			? (dir => [dir + '/*.{ts,tsx}', dir + '/!(node_modules)/**/*.{ts,tsx}'])(
					require('path').dirname(require('path').resolve(process.env.HEDON_EXTENSIONS)),
				)
			: []),
	],
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
			keyframes: {
				'accordion-down': {
					from: {
						height: 0
					},
					to: {
						height: 'var(--radix-accordion-content-height)'
					}
				},
				'accordion-up': {
					from: {
						height: 'var(--radix-accordion-content-height)'
					},
					to: {
						height: 0
					}
				},
				wiggle: {
					'0%, 100%': { transform: 'rotate(-8deg)' },
					'50%': { transform: 'rotate(8deg)' }
				},
				// Scan progress bar emptying; duration is set inline from SCAN_LENGTH
				'scan-progress': {
					from: { width: '100%' },
					to: { width: '0%' }
				},
				// LiveMark while scanning: a wave out from the mark per beat
				// (three staggered, 2.4 s each), and the dot's beat (0.8 s)
				'mark-wave': {
					'0%': { transform: 'scale(0.35)', opacity: '0.8' },
					'100%': { transform: 'scale(1.9)', opacity: '0' }
				},
				'mark-pulse': {
					'0%': { transform: 'scale(1.22)' },
					'45%, 100%': { transform: 'scale(1)' }
				},
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out',
				wiggle: 'wiggle 0.5s ease-in-out infinite',
				'scan-progress': 'scan-progress linear forwards',
				'mark-wave': 'mark-wave 2.4s cubic-bezier(0.2, 0.6, 0.4, 1) infinite',
				'mark-pulse': 'mark-pulse 0.8s ease-out infinite'
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			// Every colour comes from the active theme (src/theme/), which sets
			// --theme-<role> CSS variables as "r g b" so opacity modifiers like
			// bg-theme-primary/20 keep working.
			colors: {
				theme: {
					background: role('background'),
					surface: role('surface'),
					raised: role('raised'),
					border: role('border'),
					text: role('text'),
					muted: role('muted'),
					primary: role('primary'),
					secondary: role('secondary'),
					success: role('success'),
					danger: role('danger'),
					info: role('info'),
					warning: role('warning'),
					'on-accent': role('on-accent')
				},
				// shadcn/ui component tokens, mapped onto the theme roles
				background: role('background'),
				foreground: role('text'),
				card: { DEFAULT: role('surface'), foreground: role('text') },
				popover: { DEFAULT: role('surface'), foreground: role('text') },
				primary: { DEFAULT: role('primary'), foreground: role('on-accent') },
				secondary: { DEFAULT: role('raised'), foreground: role('text') },
				muted: { DEFAULT: role('raised'), foreground: role('muted') },
				accent: { DEFAULT: role('secondary'), foreground: role('on-accent') },
				destructive: { DEFAULT: role('danger'), foreground: role('on-accent') },
				border: role('border'),
				input: role('border'),
				ring: role('secondary'),
				chart: {
					'1': role('primary'),
					'2': role('secondary'),
					'3': role('success'),
					'4': role('info'),
					'5': role('warning')
				}
			},
			// Theme shadows: the active theme's shadow style (glow / neon / hard /
			// none) sets these variables, see src/theme/styles.ts
			boxShadow: {
				'theme-panel': 'var(--theme-shadow-panel)',
				'theme-button': 'var(--theme-shadow-button)',
				'theme-pop': 'var(--theme-shadow-pop)',
				'theme-tooltip': 'var(--theme-shadow-tooltip)'
			},
			dropShadow: {
				'theme-glow': 'var(--theme-shadow-drop)'
			}
		}
	},
	plugins: [require("tailwindcss-animate")],
}