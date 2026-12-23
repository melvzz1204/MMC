export const colors = {
  ink: '#0a1f34',
  navy: '#12314e',
  blue: '#1468c4',
  blueDeep: '#0f529b',
  blueSoft: '#e8f2fd',
  gold: '#f4b740',
  goldSoft: '#ffd968',
  paper: '#f7f5f0',
  mist: '#e6edf4',
  canvas: '#f2f5f8',
  line: '#dee7f0',
  steel: '#526374',
  white: '#ffffff',
  success: '#047857',
  successBg: '#ecfdf5',
  warning: '#b45309',
  warningBg: '#fffbeb',
  danger: '#b42318',
  dangerBg: '#fff6f5',
  dangerBorder: '#f0b4ae',
} as const

export const shadows = {
  card: {
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  lift: {
    shadowColor: colors.ink,
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 7,
  },
} as const
