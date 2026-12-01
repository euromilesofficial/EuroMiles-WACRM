/* Unsaved-changes flag. The editor sets it while its draft differs from the saved workflow.
   App uses it to ask before navigating away (spec §1.3, WB-005). */
let dirty = false;
export function setDirty(v: boolean) { dirty = v; }
export function isDirty() { return dirty; }
