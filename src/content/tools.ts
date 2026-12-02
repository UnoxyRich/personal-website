export interface ToolGroup {
  id: string
  label: string
  zhLabel: string
  summary: string
  items: string[]
}

export const toolGroups: ToolGroup[] = [
  {
    id: 'code',
    label: 'Code',
    zhLabel: '编码',
    summary: 'Languages, runtimes, and frontend frameworks for shipping fast web tools.',
    items: [
      'VS Code',
      'TypeScript',
      'JavaScript',
      'Python',
      'HTML',
      'CSS',
      'Vue',
      'React',
      'Astro',
      'Node.js',
      'Bun',
      'Go',
      'Ruby',
      'Java',
      'SQLite',
      'AutoHotkey',
    ],
  },
  {
    id: 'create',
    label: 'Create',
    zhLabel: '视觉与剪辑',
    summary: 'Motion graphics, 3D modeling, compositing, audio production, and capture.',
    items: [
      'Blender',
      'After Effects',
      'Premiere Pro',
      'Photoshop',
      'Illustrator',
      'Media Encoder',
      'Audacity',
      'OBS Studio',
      'Krita',
      'Live2D Cubism',
      'Cinema 4D',
      'FL Studio',
      'HandBrake',
      'Upscayl',
      'Video2X',
    ],
  },
  {
    id: 'ai',
    label: 'AI / Local',
    zhLabel: '智能与本地模型',
    summary: 'Frontier models, local inference runners, and agentic coding workflows.',
    items: [
      'ChatGPT',
      'Claude',
      'DeepSeek',
      'LM Studio',
      'AIRI',
      'Claude CLI',
      'GitHub Copilot',
    ],
  },
  {
    id: 'ops',
    label: 'Ops',
    zhLabel: '系统与网络',
    summary: 'Containers, packet inspection, tunnels, shells, and multi-OS environments.',
    items: [
      'GitHub',
      'Git',
      'GitHub CLI',
      'GitHub Desktop',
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
      'Linux',
      'macOS',
      'Windows',
    ],
  },
]

export const allTools: string[] = toolGroups.flatMap((g) => g.items)
