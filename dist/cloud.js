// This preparation copy has no remote database or authentication adapter.
const disabled=()=>{throw new Error('Remote connections are disabled in this local preparation copy.');};
export const cloudConfig=()=>null;
export const configure=disabled;
export const signIn=async()=>disabled();
export const signOut=async()=>{};
export const hasSession=()=>false;
export const sessionEmail=()=>'';
export const loadCloud=async()=>disabled();
export const saveCloud=async()=>disabled();
