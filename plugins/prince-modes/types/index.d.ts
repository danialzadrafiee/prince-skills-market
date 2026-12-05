// A skill the dashboard can switch on (each is a plugin in prince-skills-market).
export type SkillName = 'developer' | 'psychiatrist' | 'machiavelli' | 'tamed'

// One mode at a time; "normal" adds nothing.
export type Persona = 'normal' | 'developer' | 'psychiatrist' | 'machiavelli'
export type Toggle = 'on' | 'off'
export type Detail = 'normal' | 'full' | 'brief'
export type Creativity = 'normal' | 'high' | 'off'

export type ModeSettings = {
  persona: Persona
  tamed: Toggle
  detail: Detail
  creativity: Creativity
}

declare module 'claude-code' {
  interface PluginState {
    'prince-modes': {
      settings: ModeSettings
      expanded: boolean
      sentSkills: SkillName[]
      sentStyle: string
    }
  }
}
