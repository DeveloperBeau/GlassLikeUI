# Toolbar

A WAI-ARIA `toolbar` of controls grouped on glass capsules, as iOS 26 toolbars. It has no fill of its own. Build it from [ToolbarItemGroup](ToolbarItemGroup.md) and [ToolbarSpacer](ToolbarSpacer.md).

## Props

- `label` (`string`), required.
- `orientation` (`'horizontal' | 'vertical'`), default `'horizontal'`.
- `children` (`Snippet`), required.
- `class` (`string`), default `''`.

## Behaviour

- One Tab stop. Left and Right (Up and Down when vertical) move between controls across groups, wrapping. Home and End jump to the ends. Disabled and hidden controls are skipped.
- Place it yourself, for example fixed to the bottom. It does not wrap or scroll.
- Hide a control with `hidden` or a class on the control or its parent, so the roving focus notices.

## Example

```svelte
<Toolbar label="Editing">
  <ToolbarItemGroup label="Markup">
    <IconButton label="Draw" type="button" onclick={save}><SymbolImage name="pencil" /></IconButton>
    <IconButton label="Tag" type="button" onclick={save}><SymbolImage name="tag" /></IconButton>
  </ToolbarItemGroup>
  <ToolbarSpacer />
  <ToolbarItemGroup>
    <IconButton label="Delete" type="button" onclick={remove}><SymbolImage name="trash" /></IconButton>
  </ToolbarItemGroup>
</Toolbar>
```

## Mistakes

Adding `tabindex` or arrow key handlers to the controls: the toolbar manages them and marks them `data-toolbar-roving`.
