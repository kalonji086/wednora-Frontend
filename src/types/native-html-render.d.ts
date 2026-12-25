declare module '@native-html/render/lib/commonjs/index.js' {
  import type { ComponentType } from 'react'
  import type { TextStyle } from 'react-native'

  type RenderHTMLProps = {
    source: { html: string }
    contentWidth: number
    baseStyle?: TextStyle
    tagsStyles?: Record<string, TextStyle>
  }

  const RenderHTML: ComponentType<RenderHTMLProps>
  export default RenderHTML
}
