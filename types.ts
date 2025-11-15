export interface Scene {
  sceneNumber: number;
  settingDetails: string;
  characterAction: string;
  cameraShot: string;
  mood: string;
  audioCues: string;
  colorTone: string;
  imageUrl?: string;
  videoUrl?: string;
}

export interface ScriptData {
  scenes: Scene[];
}

export interface ScriptSettings {
  style: string;
  characterArchetypes: string;
  scriptRequirements: string;
}

export interface Character {
  id: string;
  name: string;
  description?: string;
  costume?: string;
  imageUrl?: string;
}