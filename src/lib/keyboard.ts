/** Enter submits only after an input-method composition has finished. */
export function shouldSubmitOnEnter(
  event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'isComposing' | 'keyCode'>
): boolean {
  // Some input methods report keyCode 229 while completing composition.
  return event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229;
}
