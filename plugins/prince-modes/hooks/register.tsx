import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { Creativity, Detail, ModeSettings, Persona, SkillName, Toggle } from '../types'

const PERSONAS: Persona[] = ['normal', 'developer', 'psychiatrist', 'machiavelli']
const TOGGLE: Toggle[] = ['off', 'on']
const DETAILS: Detail[] = ['brief', 'normal', 'full']
const CREATIVITIES: Creativity[] = ['high', 'normal', 'off']

const DEFAULTS: ModeSettings = { persona: 'normal', tamed: 'off', detail: 'normal', creativity: 'normal' }

const PERSONA_LABEL: Record<Persona, string> = { normal: 'Normal', developer: 'Dev', psychiatrist: 'Psy', machiavelli: 'Machia' }
const DETAIL_LABEL: Record<Detail, string> = { brief: 'Short', normal: 'Normal', full: 'Full' }
const CREATIVITY_LABEL: Record<Creativity, string> = { high: 'A lot', normal: 'Normal', off: 'Literal' }

// "normal" sends no instruction: Claude answers the way it would anyway.
const DETAIL_TEXT: Record<Detail, string> = {
  normal: '',
  full: 'Explain fully: give the background, the reasoning, concrete examples and the details that matter. Do not trim for brevity.',
  brief: 'Be brief and tidy: lead with the answer, then at most a short bulleted list. No preamble, no recap, no long paragraphs.',
}
const CREATIVITY_TEXT: Record<Creativity, string> = {
  normal: '',
  high: 'Be creative: bring fresh angles, ideas, analogies and suggestions beyond what was literally asked.',
  off: 'Creativity off: answer exactly what was asked and nothing else. No extra ideas, no suggestions, no follow-up offers, no tangents, no closing remarks. Not one word beyond the answer.',
}

const MARKET = 'prince-skills-market'

const settings = atom({ plugin: 'prince-modes', key: 'settings' } as const, DEFAULTS)
const expanded = atom({ plugin: 'prince-modes', key: 'expanded' } as const, false)
// What the conversation already carries, so rules are sent only when they change.
const sentSkills = atom({ plugin: 'prince-modes', key: 'sentSkills' } as const, [] as SkillName[])
const sentStyle = atom({ plugin: 'prince-modes', key: 'sentStyle' } as const, '')

const home = async ($: EngineInterface) => (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE')) ?? ''
const configFile = async ($: EngineInterface) => `${await home($)}/.claude/prince-modes.json`

const pick = <T extends string>(allowed: T[], value: unknown, fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback

async function loadSettings($: EngineInterface): Promise<ModeSettings> {
  let s: Record<string, any> = {}
  try {
    s = JSON.parse(await $.fs.read(await configFile($)))
  } catch {}
  return {
    persona: pick(PERSONAS, s.persona, DEFAULTS.persona),
    tamed: pick(TOGGLE, s.tamed, DEFAULTS.tamed),
    detail: pick(DETAILS, s.detail, DEFAULTS.detail),
    creativity: pick(CREATIVITIES, s.creativity, DEFAULTS.creativity),
  }
}

const saveSettings = async ($: EngineInterface, s: ModeSettings) =>
  $.fs.write(await configFile($), JSON.stringify(s, null, 2) + '\n')

function activeSkills(s: ModeSettings): SkillName[] {
  const out: SkillName[] = []
  if (s.persona !== 'normal') out.push(s.persona)
  if (s.tamed === 'on') out.push('tamed')
  return out
}

// Finds a skill's SKILL.md: the installed copy from the marketplace (newest version),
// else the marketplace source folder while developing.
async function skillText($: EngineInterface, skill: SkillName): Promise<string | undefined> {
  const h = await home($)
  const cached = `${h}/.claude/plugins/cache/${MARKET}/${skill}`
  const versions = (await $.fs.list(cached).catch(() => []))
    .filter(d => d.kind === 'dir')
    .map(d => d.name)
    .sort()
  const candidates = [
    ...versions.reverse().map(v => `${cached}/${v}/skills/${skill}/SKILL.md`),
    `${h}/projects/${MARKET}/plugins/${skill}/skills/${skill}/SKILL.md`,
  ]
  for (const file of candidates) {
    const text = await $.fs.read(file).catch(() => undefined)
    if (typeof text === 'string') return text.replace(/^---\n[\s\S]*?\n---\n/, '').trim()
  }
  return undefined
}

const styleKey = (s: ModeSettings) => `${s.detail}/${s.creativity}`

function styleText(s: ModeSettings): string {
  const parts = [DETAIL_TEXT[s.detail], CREATIVITY_TEXT[s.creativity]].filter(Boolean)
  if (parts.length === 0) return '# Response style: back to your normal default — the earlier detail and creativity instructions no longer apply.'
  return `# Response style from now on (until told it changed)\n\n${parts.map(p => `- ${p}`).join('\n')}`
}


export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await update($, settings, () => DEFAULTS)
    const s = await loadSettings($)
    await update($, settings, () => s)
    await update($, expanded, () => false)
    await update($, sentSkills, () => [])
    await update($, sentStyle, () => styleKey(DEFAULTS))
    return next(e)
  })

  // A compaction drops what was sent: send it again on the next message.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    await update($, sentSkills, () => [])
    await update($, sentStyle, () => styleKey(DEFAULTS))
    return result
  })

  // Attaches rules beside the prompt only when something changed
  // (first message, a new pick, after a compaction), so they aren't repeated every turn.
  on('prompt.submit', async ($, e, next) => {
    const s = await read($, settings)
    const already = await read($, sentSkills)
    const lastStyle = await read($, sentStyle)

    const active = activeSkills(s)
    const context: string[] = []
    for (const name of already) {
      if (!active.includes(name)) context.push(`# ${name} mode is now OFF — stop applying its rules.`)
    }
    for (const name of active) {
      if (already.includes(name)) continue
      const text = await skillText($, name)
      context.push(
        text
          ? `# ${name} mode is ON — follow these rules from now on, until told the mode is off\n\n${text}`
          : `# ${name} mode is ON — load the \`${name}:${name}\` skill now and follow it from now on.`,
      )
    }
    if (styleKey(s) !== lastStyle) context.push(styleText(s))

    if (context.length === 0) return next(e)
    await update($, sentSkills, () => active)
    await update($, sentStyle, () => styleKey(s))
    return next({ ...e, context: [...(e.context ?? []), ...context] })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    // Other mods share this slot: draw theirs below ours instead of replacing it.
    const below = await next(e).catch(() => undefined)
    const s = await read($, settings)
    const isOpen = await read($, expanded)
    const { Box, Button, Text } = $.ui.resolve(e)
    // bodyColumns counts terminal cells; a graphical surface sizes itself.
    const isTerminal = e.surface === 'terminal'
    const width = isTerminal ? e.props.bodyColumns : undefined
    const stack = (mine: NonNullable<typeof below>) => (below ? <Box flexDirection="column">{mine}{below}</Box> : mine)

    const set = async (patch: Partial<ModeSettings>) => {
      const updated = { ...(await read($, settings)), ...patch } as ModeSettings
      await update($, settings, () => updated)
      await saveSettings($, updated)
    }
    const flip = () => update($, expanded, x => !x)
    const tamedOn = s.tamed === 'on'

    // As ponytail draws its levels: the chosen one a filled pill, the rest quiet text you can click.
    const chips = <T extends string>(key: keyof ModeSettings, values: T[], labels: Record<T, string>) =>
      values.map(v => (
        <Button
          key={`${key}-${v}`}
          label={labels[v]}
          {...(s[key] === v ? { variant: 'primary' as const } : { plain: true as const, dimColor: true })}
          onPress={() => set({ [key]: v })}
        />
      ))
    const tamed = (
      <Button key="tamed" plain onPress={() => set({ tamed: tamedOn ? 'off' : 'on' })}>
        <Text color={tamedOn ? 'error' : 'inactive'}>●</Text>{' '}
        <Text color={tamedOn ? 'error' : undefined} dimColor={!tamedOn}>
          Tame
        </Text>
      </Button>
    )
    const topRow = (extra: RenderChildren) => (
      <Box flexDirection="row" alignItems="center" gap={1} width="100%">
        {chips('persona', PERSONAS, PERSONA_LABEL)}
        <Box flexGrow={1} />
        {extra}
        {tamed}
        {/* ▼ opens the full panel, ▲ folds it back to one line. */}
        <Button key="size" plain onPress={flip}>
          <Text dimColor>{isOpen ? '▲' : '▼'}</Text>
        </Button>
      </Box>
    )

    if (!isOpen) {
      // One click steps to the next value (Short → Normal → Full → Short), right in the compact line.
      const cycler = <T extends string>(key: 'detail' | 'creativity', name: string, values: T[], labels: Record<T, string>) => {
        const current = s[key] as T
        const nextValue = values[(values.indexOf(current) + 1) % values.length] ?? values[0]!
        return (
          <Button key={`cycle-${key}`} plain onPress={() => set({ [key]: nextValue })}>
            <Text dimColor>{name} </Text>
            <Text dimColor={current === 'normal'}>{labels[current]}</Text>
          </Button>
        )
      }
      // An explicit row: a bare fragment here was drawn as a column, one under the other.
      const summary = (
        <Box flexDirection="row" alignItems="center" gap={2}>
          {cycler('detail', 'Detail', DETAILS, DETAIL_LABEL)}
          {cycler('creativity', 'Creative', CREATIVITIES, CREATIVITY_LABEL)}
        </Box>
      )
      return stack(
        <Box flexDirection="column" width={width}>
          {topRow(summary)}
        </Box>,
      )
    }

    const LINE =
      '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1" viewBox="0 0 2000 1" preserveAspectRatio="none"><rect width="2000" height="1" fill="#8a8a8a" fill-opacity="0.3"/></svg>'
    let divider: RenderChildren = (
      <Text dimColor wrap="truncate-end">
        {'─'.repeat(e.props.bodyColumns)}
      </Text>
    )
    if (e.surface === 'desktop') {
      const { Svg } = $.ui.resolve(e)
      divider = <Svg alt="" height={1} source={LINE} />
    }

    // As ponytail's metric columns: a dim name on top, the choices under it.
    const group = (name: string, body: RenderChildren) => (
      <Box flexDirection="column">
        <Text dimColor>{name}</Text>
        <Box flexDirection="row" alignItems="center" gap={1}>
          {body}
        </Box>
      </Box>
    )

    return stack(
      <Box flexDirection="column" width={width} gap={isTerminal ? 0 : 1}>
        {topRow(null)}
        {divider}
        <Box flexDirection="row" gap={6}>
          {group('Detail', chips('detail', DETAILS, DETAIL_LABEL))}
          {group('Creative', chips('creativity', CREATIVITIES, CREATIVITY_LABEL))}
        </Box>
      </Box>,
    )
  })
}
