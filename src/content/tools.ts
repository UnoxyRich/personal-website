export interface ToolGroup {
  id: string
  label: string
  zhLabel: string
  summary: string
  items: string[]
}

export interface HardwareSpec {
  name: string
  spec: string
  role: string
}

export const toolGroups: ToolGroup[] = [
  {
    id: 'code',
    label: 'Code',
    zhLabel: '编码与跨端',
    summary: 'Languages, native mobile SDKs, desktop shells, and web frameworks for shipping fast tools.',
    items: [
      'VS Code',
      'TypeScript',
      'JavaScript',
      'Python',
      'Rust',
      'Swift',
      'Kotlin',
      'C',
      'Dart',
      'Vue',
      'React',
      'Next.js',
      'Astro',
      'Electron',
      'Tailwind CSS',
      'Node.js',
      'Bun',
      'Go',
      'Ruby',
      'Java',
      'HTML',
      'CSS',
      'SQLite',
      'AutoHotkey',
    ],
  },
  {
    id: 'create',
    label: 'Create',
    zhLabel: '视觉与剪辑',
    summary: 'Motion graphics, 3D modeling, compositing, audio production, and capture (8M+ cross-platform views).',
    items: [
      'After Effects',
      'Premiere Pro',
      'Blender',
      'Photoshop',
      'Illustrator',
      'Media Encoder',
      'Cinema 4D',
      'Live2D Cubism',
      'Krita',
      'OBS Studio',
      'FL Studio',
      'Audacity',
      'HandBrake',
      'Upscayl',
      'Video2X',
    ],
  },
  {
    id: 'ai',
    label: 'AI / Local',
    zhLabel: '智能与本地模型',
    summary: 'Agentic coding CLIs, frontier models, and local-first inference workflows (5.1B Codex tokens).',
    items: [
      'Codex',
      'Claude Code',
      'Claude',
      'ChatGPT',
      'DeepSeek',
      'LM Studio',
      'AIRI',
      'GitHub Copilot',
    ],
  },
  {
    id: 'ops',
    label: 'Ops',
    zhLabel: '系统与网络',
    summary: 'Edge deployments, CI automation, packet diagnostics, tunnels, and daily three-OS rotation.',
    items: [
      'Arch Linux',
      'macOS',
      'Windows',
      'Cloudflare Workers',
      'Cloudflare D1 / R2',
      'GitHub Actions',
      'GitHub',
      'Git',
      'GitHub CLI',
      'GitHub Desktop',
      'Cargo',
      'Docker',
      'Google Cloud SDK',
      'WezTerm',
      'MSYS2',
      'VirtualBox',
      'Burp Suite',
      'Wireshark',
      'Nmap',
      'WireGuard',
      'OpenVPN',
    ],
  },
]

export const hardwareRig: HardwareSpec[] = [
  { name: 'Mac Studio', spec: 'M4 Max · 128GB RAM', role: 'Primary workstation / local AI & AE' },
  { name: 'ASUS TX5 Pro', spec: 'RTX 4070 · 32GB RAM', role: 'Windows & Arch Linux / GPU & gaming' },
  { name: 'MacBook Neo', spec: '8GB RAM', role: 'Portable coding & hackathons' },
  { name: 'Raspberry Pi 5', spec: '8GB RAM', role: 'Always-on edge & network lab' },
]

export const allTools: string[] = toolGroups.flatMap((g) => g.items)
