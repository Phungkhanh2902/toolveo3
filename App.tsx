
import React, { useState, useCallback, ChangeEvent, useEffect, useRef, useMemo } from 'react';
import { Scene, ScriptData, ScriptSettings, Character } from './types';
import { generateScript, generateImageForScene, generateVideoForScene } from './services/geminiService';
import { getCharacters, saveCharacter, deleteCharacterDB } from './services/dbService';

// --- Constants ---
const DEFAULT_SCRIPT_SETTINGS: ScriptSettings = {
  style: 'phong cách hoạt hình Pixar chân thực, màu sắc tươi sáng',
  characterArchetypes: '',
  scriptRequirements: 'Mỗi cảnh quay dài từ 3 đến 4 giây.\nNội dung, bối cảnh, khung cảnh phải nhất quán và liền mạch.\nMỗi phân cảnh phải nêu rõ chi tiết các yếu tố sau: Bối cảnh, Hành động nhân vật (cực kỳ chi tiết, đến những tiểu tiết nhỏ), Khung cảnh, góc quay.\nNội dung mô tả trong các phân cảnh nhỏ phải là một đoạn văn liền mạch, không xuống dòng.',
};


// --- Helper Components & Hooks ---

// Custom hook for lazy loading images using IntersectionObserver
// FIX: Made the hook generic to support different element types for the ref.
const useLazyLoad = <T extends HTMLElement>(options?: IntersectionObserverInit) => {
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<T>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        // Cập nhật state khi trạng thái giao cắt thay đổi
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      {
        rootMargin: '0px',
        threshold: 0.1,
        ...options,
      }
    );

    const currentElement = ref.current;
    if (currentElement) {
      observer.observe(currentElement);
    }

    return () => {
      if (currentElement) {
        observer.unobserve(currentElement);
      }
    };
  }, [options]);

  return [ref, isVisible] as const;
};


const LoadingSpinner: React.FC<{ message?: string | null }> = ({ message }) => (
  <div className="flex flex-col justify-center items-center p-8">
    <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-purple-500"></div>
    {message && <p className="mt-4 text-lg text-purple-300 animate-pulse">{message}</p>}
  </div>
);

const ErrorDisplay: React.FC<{ message: string }> = ({ message }) => (
  <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg relative my-4" role="alert">
    <strong className="font-bold">Lỗi! </strong>
    <span className="block sm:inline">{message}</span>
  </div>
);

const ViewToggleButton: React.FC<{ isJsonView: boolean; onToggle: () => void }> = ({ isJsonView, onToggle }) => (
  <button
    onClick={onToggle}
    className="bg-gray-700 hover:bg-purple-700 text-white font-bold py-2 px-4 rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
  >
    {isJsonView ? 'Xem dạng kịch bản' : 'Xem dạng JSON'}
  </button>
);


// --- Character Management Components ---

interface CharacterCardProps {
  character: Character;
  onUpdate: (id: string, updates: Partial<Character>) => void;
  onRemove: (id: string) => void;
  isLoading: boolean;
}

const CharacterCard: React.FC<CharacterCardProps> = ({ character, onUpdate, onRemove, isLoading }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cardRef, isVisible] = useLazyLoad<HTMLDivElement>({ rootMargin: '200px' });

  const handleImageUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      onUpdate(character.id, { imageUrl: e.target?.result as string });
    };
    reader.readAsDataURL(file);
  };

  const triggerFileUpload = () => {
    if (!isLoading) {
      fileInputRef.current?.click();
    }
  };

  return (
    <div ref={cardRef} className="relative bg-gray-800 p-4 rounded-lg flex flex-col items-center gap-3 border border-gray-700 transition-shadow hover:shadow-lg hover:shadow-purple-900/50">
      <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
      <button onClick={() => onRemove(character.id)} className="absolute top-2 right-2 text-gray-500 hover:text-red-500 transition-colors z-20" disabled={isLoading} aria-label="Remove character">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
      </button>
      
      <div className="relative group w-24 h-24">
        <div onClick={triggerFileUpload} className={`w-24 h-24 rounded-full bg-gray-700 flex items-center justify-center overflow-hidden border-2 border-gray-600 transition-all ${!isLoading && 'cursor-pointer hover:border-purple-500'}`}>
          {character.imageUrl && isVisible ? (
            <img src={character.imageUrl} alt={character.name || 'Character'} className="w-full h-full object-cover" />
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          )}
        </div>
        <div onClick={triggerFileUpload} className={`absolute inset-0 rounded-full bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity ${isLoading ? '' : 'cursor-pointer'}`}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
        </div>
        {character.imageUrl && isVisible && (
            <button onClick={() => onUpdate(character.id, {imageUrl: ''})} className="absolute bottom-0 right-0 bg-red-600 hover:bg-red-700 p-1 rounded-full text-white z-10 transition-transform hover:scale-110" title="Remove image" disabled={isLoading}>
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
            </button>
        )}
      </div>

      <div className="w-full flex flex-col gap-2">
        <input
          type="text"
          placeholder="Tên nhân vật..."
          value={character.name}
          onChange={(e) => onUpdate(character.id, { name: e.target.value })}
          className="w-full text-center bg-gray-900 border-2 border-gray-600 rounded-md p-2 focus:ring-1 focus:ring-purple-500 focus:border-purple-500 transition text-white"
          disabled={isLoading}
        />
         <textarea
            placeholder="Mô tả ngắn..."
            value={character.description || ''}
            onChange={(e) => onUpdate(character.id, { description: e.target.value })}
            className="w-full text-xs bg-gray-900 border-2 border-gray-600 rounded-md p-2 focus:ring-1 focus:ring-purple-500 focus:border-purple-500 transition text-white resize-none"
            rows={2}
            disabled={isLoading}
        />
        <textarea
            placeholder="Trang phục..."
            value={character.costume || ''}
            onChange={(e) => onUpdate(character.id, { costume: e.target.value })}
            className="w-full text-xs bg-gray-900 border-2 border-gray-600 rounded-md p-2 focus:ring-1 focus:ring-purple-500 focus:border-purple-500 transition text-white resize-none"
            rows={2}
            disabled={isLoading}
        />
      </div>
    </div>
  );
};


// --- Scene Components ---

interface CharacterSelectItemProps {
  character: Character;
  isSelected: boolean;
  onToggle: (character: Character) => void;
}

const CharacterSelectItem: React.FC<CharacterSelectItemProps> = ({ character, isSelected, onToggle }) => {
  const [charRef, isCharVisible] = useLazyLoad<HTMLButtonElement>({ rootMargin: '100px' });

  return (
    <button
      ref={charRef}
      onClick={() => onToggle(character)}
      title={character.name}
      className={`flex items-center gap-2 p-1 pr-3 rounded-full transition-all border-2 ${isSelected ? 'bg-purple-900/50 border-purple-500' : 'bg-gray-700/50 border-transparent hover:border-gray-500'}`}
    >
      <div className="w-8 h-8 rounded-full bg-gray-600 flex items-center justify-center overflow-hidden">
        {character.imageUrl && isCharVisible ? (
          <img src={character.imageUrl} alt={character.name} className="w-full h-full object-cover" />
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        )}
      </div>
      <span className={`text-sm font-medium ${isSelected ? 'text-purple-300' : 'text-gray-300'}`}>{character.name}</span>
    </button>
  );
};


interface SceneCardProps {
  scene: Scene;
  allCharacters: Character[];
  onSceneUpdate: (updatedScene: Scene) => void;
  onGenerateImage: (scene: Scene, charactersForScene: Character[]) => void;
  onDownloadImage: (imageUrl: string, sceneNumber: number) => void;
  onZoomImage: (imageUrl: string) => void;
  isGenerating: boolean;
  generationError: string | null;
  onGenerateVideo: (scene: Scene) => void;
  onDownloadVideo: (videoUrl: string, sceneNumber: number) => void;
  isVideoGenerating: boolean;
  videoGenerationError: string | null;
}

const SceneCard: React.FC<SceneCardProps> = ({ 
  scene, allCharacters, onSceneUpdate, 
  onGenerateImage, onDownloadImage, onZoomImage, isGenerating, generationError,
  onGenerateVideo, onDownloadVideo, isVideoGenerating, videoGenerationError
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedScene, setEditedScene] = useState<Scene>(scene);
  const [selectedCharacters, setSelectedCharacters] = useState<Character[]>([]);
  const [cardRef, isVisible] = useLazyLoad<HTMLDivElement>({ rootMargin: '400px' });

  useEffect(() => {
    setEditedScene(scene);
  }, [scene]);
  
  useEffect(() => {
    const charactersInAction = allCharacters.filter(char => 
        char.name && scene.characterAction.toLowerCase().includes(char.name.toLowerCase())
    );
    // Đảm bảo mỗi nhân vật chỉ được chọn một lần, ngay cả khi tên xuất hiện nhiều lần
    const uniqueCharactersInAction = Array.from(new Map(charactersInAction.map(c => [c.id, c])).values());
    setSelectedCharacters(uniqueCharactersInAction);
  }, [scene.characterAction, allCharacters]);

  const handleInputChange = (field: keyof Scene, value: string | number) => {
    setEditedScene(prev => ({...prev, [field]: value}));
  };

  const handleSaveEdit = () => {
    onSceneUpdate(editedScene);
    setIsEditing(false);
  };
  
  const handleToggleCharacter = (character: Character) => {
    setSelectedCharacters(prev => {
        const isSelected = prev.some(c => c.id === character.id);
        if (isSelected) {
            return prev.filter(c => c.id !== character.id);
        } else {
            return [...prev, character];
        }
    });
  };

  const MediaArea = () => {
    
    // Video is generating
    if (isVideoGenerating) {
      return (
        <div className="aspect-video flex flex-col justify-center items-center bg-gray-700/50 rounded-lg">
           <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-400"></div>
           <p className="mt-3 text-sm text-gray-400">Đang tạo video...</p>
           <p className="mt-1 text-xs text-gray-500">Quá trình này có thể mất vài phút.</p>
        </div>
      );
    }

    // Video generation failed
    if (videoGenerationError) {
      return (
        <div className="aspect-video flex flex-col justify-center items-center bg-red-900/30 rounded-lg p-2 text-center">
           <p className="text-red-400 text-sm font-semibold">Lỗi tạo video</p>
           <p className="text-red-400 text-xs mt-1 max-w-full break-words">{videoGenerationError}</p>
           <button onClick={() => onGenerateVideo(scene)} className="mt-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold py-1 px-3 rounded">Thử lại</button>
        </div>
      );
    }
    
    // Video exists, show player
    if (scene.videoUrl && isVisible) {
      return (
        <div className="relative group aspect-video bg-gray-900 rounded-lg overflow-hidden">
          <video key={scene.videoUrl} controls autoPlay muted loop className="w-full h-full object-cover">
            <source src={scene.videoUrl} type="video/mp4" />
            Trình duyệt của bạn không hỗ trợ thẻ video.
          </video>
          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
            <button onClick={() => onDownloadVideo(scene.videoUrl!, scene.sceneNumber)} title="Tải video xuống" className="text-white p-2 bg-black/50 rounded-full hover:bg-black/80 transition-colors"><svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg></button>
            <button onClick={() => onGenerateVideo(scene)} title="Tạo lại video" disabled={isVideoGenerating} className="text-white p-2 bg-black/50 rounded-full hover:bg-black/80 disabled:opacity-50 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0011.664 0l3.181-3.183m-4.991-2.696L7.985 5.987m0 0v4.992m0 0h4.992" /></svg>
            </button>
          </div>
        </div>
      );
    }
    

    // --- Fallback to Image Area ---
    const imagePlaceholder = (
        <div className="aspect-video flex flex-col justify-center items-center bg-gray-900/50 border-2 border-dashed border-gray-600 rounded-lg">
            <div className="animate-pulse">
                <svg className="w-10 h-10 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14" /></svg>
            </div>
            <p className="mt-2 text-sm text-gray-500">Đang tải ảnh...</p>
        </div>
    );
    
    return (
      <>
        {scene.imageUrl && isVisible ? (
          <div className="relative group aspect-video bg-gray-900 rounded-lg overflow-hidden">
            <img src={scene.imageUrl} alt={`Generated for scene ${scene.sceneNumber}`} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
                <button onClick={() => onZoomImage(scene.imageUrl!)} title="Phóng to" className="text-white p-2 bg-black/50 rounded-full hover:bg-black/80 transition-colors"><svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" /></svg></button>
                <button onClick={() => onDownloadImage(scene.imageUrl!, scene.sceneNumber)} title="Tải xuống" className="text-white p-2 bg-black/50 rounded-full hover:bg-black/80 transition-colors"><svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg></button>
                <button onClick={() => onGenerateImage(scene, selectedCharacters)} title="Tạo lại" disabled={isGenerating} className="text-white p-2 bg-black/50 rounded-full hover:bg-black/80 disabled:opacity-50 transition-colors"><svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0011.664 0l3.181-3.183m-4.991-2.696L7.985 5.987m0 0v4.992m0 0h4.992" /></svg></button>
            </div>
          </div>
        ) : scene.imageUrl && !isVisible ? (
          imagePlaceholder
        ) : isGenerating ? (
          <div className="aspect-video flex flex-col justify-center items-center bg-gray-700/50 rounded-lg">
             <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-purple-400"></div>
             <p className="mt-2 text-sm text-gray-400">Đang tạo ảnh...</p>
          </div>
        ) : generationError ? (
           <div className="aspect-video flex flex-col justify-center items-center bg-red-900/30 rounded-lg p-2 text-center">
              <p className="text-red-400 text-sm font-semibold">Lỗi tạo ảnh</p>
              <p className="text-red-400 text-xs mt-1">{generationError}</p>
              <button onClick={() => onGenerateImage(scene, selectedCharacters)} className="mt-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold py-1 px-3 rounded">Thử lại</button>
           </div>
        ) : (
          <div className="aspect-video flex flex-col justify-center items-center bg-gray-900/50 border-2 border-dashed border-gray-600 rounded-lg p-4">
              <h4 className="font-semibold text-gray-400 mb-3">Chưa có ảnh cho phân cảnh này.</h4>
              <p className="text-sm text-gray-500 mb-4 text-center">Chọn nhân vật (nếu có) và nhấn nút để tạo ảnh.</p>
               <button onClick={() => onGenerateImage(scene, selectedCharacters)} disabled={isGenerating} className="w-full max-w-xs flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-4 rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" /><path d="M5 2a3 3 0 00-3 3v10a3 3 0 003 3h10a3 3 0 003-3V9a1 1 0 10-2 0v6a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1h6a1 1 0 100-2H5z" /></svg>Tạo ảnh cho phân cảnh</button>
          </div>
        )}
        
        {scene.imageUrl && isVisible && (
          <div className="mt-4">
            <button onClick={() => onGenerateVideo(scene)} disabled={isVideoGenerating} className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M10 12a2 2 0 100-4 2 2 0 000 4z" /><path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.022 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" /></svg>
              Tạo Video từ Ảnh
            </button>
          </div>
        )}
        
      </>
    );
  };


  return (
    <div ref={cardRef} className="bg-gray-800 border border-gray-700 rounded-xl shadow-lg overflow-hidden flex flex-col h-full transition-all duration-300 ease-in-out">
      <div className="p-6 flex-grow flex flex-col">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-2xl font-bold text-purple-400">Phân cảnh {scene.sceneNumber}</h3>
          {isEditing ? (
             <button onClick={handleSaveEdit} className="bg-green-600 hover:bg-green-700 text-white font-bold py-1 px-3 rounded-lg text-sm">Lưu</button>
          ) : (
             <button onClick={() => setIsEditing(true)} className="text-gray-400 hover:text-white"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" /><path fillRule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clipRule="evenodd" /></svg></button>
          )}
        </div>
        
        <div className="mb-6 pb-6 border-b border-gray-700">
            <MediaArea />
        </div>

        {allCharacters.length > 0 && (
            <div className="mb-6">
                <p className="text-sm font-semibold text-gray-400 mb-2">Nhân vật trong cảnh (tự động gợi ý):</p>
                <div className="flex flex-wrap gap-3">
                    {allCharacters.map(char => (
                        <CharacterSelectItem
                            key={char.id}
                            character={char}
                            isSelected={selectedCharacters.some(c => c.id === char.id)}
                            onToggle={handleToggleCharacter}
                        />
                    ))}
                </div>
            </div>
        )}

        <div className="space-y-4 text-gray-300 flex-grow">
          {isEditing ? (
            <>
              <div><p className="font-semibold text-gray-100">🎬 Bối cảnh:</p><textarea value={editedScene.settingDetails} onChange={e => handleInputChange('settingDetails', e.target.value)} className="w-full bg-gray-700 rounded p-1 text-sm"/></div>
              <div><p className="font-semibold text-gray-100">🏃‍♂️ Hành động:</p><textarea value={editedScene.characterAction} onChange={e => handleInputChange('characterAction', e.target.value)} className="w-full bg-gray-700 rounded p-1 text-sm"/></div>
              <div><p className="font-semibold text-gray-100">🎥 Góc quay:</p><textarea value={editedScene.cameraShot} onChange={e => handleInputChange('cameraShot', e.target.value)} className="w-full bg-gray-700 rounded p-1 text-sm"/></div>
              <div><p className="font-semibold text-gray-100">🎵 Âm thanh:</p><textarea value={editedScene.audioCues} onChange={e => handleInputChange('audioCues', e.target.value)} className="w-full bg-gray-700 rounded p-1 text-sm"/></div>
              <div><p className="font-semibold text-gray-100">🎨 Tông màu:</p><input type="text" value={editedScene.colorTone} onChange={e => handleInputChange('colorTone', e.target.value)} className="w-full bg-gray-700 rounded p-1 text-sm"/></div>
              <div><p className="font-semibold text-gray-100">🎭 Tâm trạng:</p><input type="text" value={editedScene.mood} onChange={e => handleInputChange('mood', e.target.value)} className="w-full bg-gray-700 rounded p-1 text-sm"/></div>
            </>
          ) : (
            <>
              <div><p className="font-semibold text-gray-100">🎬 Bối cảnh:</p><p>{scene.settingDetails}</p></div>
              <div><p className="font-semibold text-gray-100">🏃‍♂️ Hành động:</p><p>{scene.characterAction}</p></div>
              <div><p className="font-semibold text-gray-100">🎥 Góc quay:</p><p>{scene.cameraShot}</p></div>
              <div><p className="font-semibold text-gray-100">🎵 Âm thanh:</p><p>{scene.audioCues}</p></div>
              <div><p className="font-semibold text-gray-100">🎨 Tông màu:</p><p className="px-3 py-1 bg-gray-700 rounded-full inline-block text-sm">{scene.colorTone}</p></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};


const ScriptFormattedView: React.FC<{ 
    data: ScriptData,
    characters: Character[],
    onSceneUpdate: (sceneNumber: number, updatedScene: Scene) => void,
    onGenerateImage: (scene: Scene, charactersForScene: Character[]) => void,
    onDownloadImage: (imageUrl: string, sceneNumber: number) => void,
    onZoomImage: (imageUrl: string) => void,
    imageGenerationStatus: { [sceneNumber: number]: { isLoading: boolean; error: string | null } },
    onGenerateVideo: (scene: Scene) => void,
    onDownloadVideo: (videoUrl: string, sceneNumber: number) => void,
    videoGenerationStatus: { [sceneNumber: number]: { isLoading: boolean; error: string | null } },
}> = ({ 
    data, characters, onSceneUpdate, 
    onGenerateImage, onDownloadImage, onZoomImage, imageGenerationStatus,
    onGenerateVideo, onDownloadVideo, videoGenerationStatus
}) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
    {data.scenes.map((scene) => (
      <SceneCard 
        key={scene.sceneNumber} 
        scene={scene}
        allCharacters={characters}
        onSceneUpdate={(updatedScene) => onSceneUpdate(scene.sceneNumber, updatedScene)}
        onGenerateImage={onGenerateImage}
        onDownloadImage={onDownloadImage}
        onZoomImage={onZoomImage}
        isGenerating={imageGenerationStatus[scene.sceneNumber]?.isLoading ?? false}
        generationError={imageGenerationStatus[scene.sceneNumber]?.error ?? null}
        onGenerateVideo={onGenerateVideo}
        onDownloadVideo={onDownloadVideo}
        isVideoGenerating={videoGenerationStatus[scene.sceneNumber]?.isLoading ?? false}
        videoGenerationError={videoGenerationStatus[scene.sceneNumber]?.error ?? null}
      />
    ))}
  </div>
);

const ScriptJsonView: React.FC<{ data: ScriptData }> = ({ data }) => {
    const dataWithoutMedia = useMemo(() => {
        return {
          ...data,
          scenes: data.scenes.map(({ imageUrl, videoUrl, ...sceneWithoutMedia }) => sceneWithoutMedia)
        }
    }, [data]);

    return (
        <div className="bg-gray-900/80 rounded-lg p-4 border border-gray-700">
            <pre className="text-sm text-green-300 whitespace-pre-wrap break-all">
                <code>{JSON.stringify(dataWithoutMedia, null, 2)}</code>
            </pre>
        </div>
    );
};

// --- Main App Component ---

function App() {
  const [storyIdea, setStoryIdea] = useState(() => localStorage.getItem('storyIdea') || '');
  const [characters, setCharacters] = useState<Character[]>([]);
  const [scriptData, setScriptData] = useState<ScriptData | null>(() => {
    try {
        const savedScript = localStorage.getItem('scriptData');
        return savedScript ? JSON.parse(savedScript) : null;
    } catch { return null; }
  });
  const [scriptSettings, setScriptSettings] = useState<ScriptSettings>(() => {
      try {
          const savedSettings = localStorage.getItem('scriptSettings');
          return savedSettings ? JSON.parse(savedSettings) : DEFAULT_SCRIPT_SETTINGS;
      } catch { return DEFAULT_SCRIPT_SETTINGS; }
  });
  const [numberOfScenes, setNumberOfScenes] = useState(20);


  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isJsonView, setIsJsonView] = useState(false);
  const [activeTab, setActiveTab] = useState<'story' | 'characters' | 'settings'>('story');
  const [suggestedCharacters, setSuggestedCharacters] = useState<string[]>([]);
  const [imageGenerationStatus, setImageGenerationStatus] = useState<{ [sceneNumber: number]: { isLoading: boolean; error: string | null } }>({});
  const [videoGenerationStatus, setVideoGenerationStatus] = useState<{ [sceneNumber: number]: { isLoading: boolean; error: string | null } }>({});
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [hasVeoApiKey, setHasVeoApiKey] = useState(false);
  const [generationProgressMessage, setGenerationProgressMessage] = useState<string | null>(null);
  
  
  // --- Veo API Key Check ---
  useEffect(() => {
    const checkKey = async () => {
        if (window.aistudio && await window.aistudio.hasSelectedApiKey()) {
            setHasVeoApiKey(true);
        }
    };
    checkKey();
  }, []);
  

  // --- Data Persistence ---
  useEffect(() => {
    // Load characters from IndexedDB on component mount
    const loadCharacters = async () => {
      try {
        const loadedCharacters = await getCharacters();
        setCharacters(loadedCharacters);
      } catch (error) {
        console.error("Failed to load characters from DB:", error);
        setError("Không thể tải dữ liệu nhân vật đã lưu. Dữ liệu có thể không được lưu trữ chính xác.");
      }
    };
    loadCharacters();
  }, []);

  useEffect(() => {
    localStorage.setItem('storyIdea', storyIdea);
  }, [storyIdea]);

  useEffect(() => {
    try {
      if (scriptData) {
        // Create a version of the script data without the heavy base64 image URLs 
        // to avoid exceeding the localStorage quota.
        // The core script text will be saved, but images will need to be regenerated on refresh.
        const storableScriptData = {
          ...scriptData,
          scenes: scriptData.scenes.map(scene => {
            const { imageUrl, videoUrl, ...rest } = scene; // If videoUrl was active
            return rest;
          })
        };
        localStorage.setItem('scriptData', JSON.stringify(storableScriptData));
      } else {
        localStorage.removeItem('scriptData');
      }
    } catch (e) { console.error("Failed to save script data to localStorage:", e); }
  }, [scriptData]);

  useEffect(() => {
    localStorage.setItem('scriptSettings', JSON.stringify(scriptSettings));
  }, [scriptSettings]);

  // --- Character Suggestion Logic ---
  useEffect(() => {
    const handler = setTimeout(() => {
        const extractNames = (text: string): string[] => {
            const nameRegex = /\b[A-Z][a-zà-ỹ']+\b/g;
            const matches = text.match(nameRegex);
            if (!matches) return [];
            const commonWords = new Set(['Ví', 'Dụ', 'Một']); 
            const potentialNames = matches.filter(name => !commonWords.has(name));
            return [...new Set(potentialNames)];
        };

        if (storyIdea.trim()) {
            const existingNames = new Set(characters.map(c => c.name).filter(Boolean));
            const newSuggestions = extractNames(storyIdea).filter(name => !existingNames.has(name));
            setSuggestedCharacters(newSuggestions);
        } else {
            setSuggestedCharacters([]);
        }
    }, 500);
    return () => clearTimeout(handler);
  }, [storyIdea, characters]);


  // --- Handlers ---
  const addCharacter = async () => {
    const newChar: Character = { id: Date.now().toString(), name: '', description: '', costume: '' };
    try {
        await saveCharacter(newChar);
        setCharacters(prev => [...prev, newChar]);
    } catch (error) {
        console.error("Failed to add character:", error);
        setError("Không thể lưu nhân vật mới.");
    }
  };

  const handleAddSuggestedCharacter = async (name: string) => {
    if (!characters.some(c => c.name === name)) {
        const newChar: Character = { id: Date.now().toString(), name, description: '', costume: '' };
        try {
            await saveCharacter(newChar);
            setCharacters(prev => [...prev, newChar]);
        } catch (error) {
            console.error("Failed to add suggested character:", error);
            setError("Không thể lưu nhân vật được đề xuất.");
        }
    }
  };
  
  const updateCharacter = async (id: string, updates: Partial<Character>) => {
    const charToUpdate = characters.find(c => c.id === id);
    if (!charToUpdate) return;
    
    const updatedChar = { ...charToUpdate, ...updates };
    try {
        await saveCharacter(updatedChar);
        setCharacters(prev => prev.map(c => (c.id === id ? updatedChar : c)));
    } catch (error) {
        console.error("Failed to update character:", error);
        setError("Không thể lưu thay đổi cho nhân vật.");
    }
  };

  const removeCharacter = async (id: string) => {
    try {
        await deleteCharacterDB(id);
        setCharacters(prev => prev.filter(c => c.id !== id));
    } catch (error) {
        console.error("Failed to remove character:", error);
        setError("Không thể xóa nhân vật.");
    }
  };

  const handleUpdateScene = useCallback((sceneNumber: number, updatedScene: Scene) => {
    setScriptData(prevData => {
      if (!prevData) return null;
      const newScenes = prevData.scenes.map(s => s.sceneNumber === sceneNumber ? updatedScene : s);
      return { ...prevData, scenes: newScenes };
    });
  }, []);
  
  const handleGenerateImage = useCallback(async (scene: Scene, charactersForScene: Character[]) => {
    setImageGenerationStatus(prev => ({ ...prev, [scene.sceneNumber]: { isLoading: true, error: null } }));
    try {
      const imageUrl = await generateImageForScene(scene, charactersForScene, scriptSettings);
      setScriptData(prevData => {
        if (!prevData) return null;
        const newScenes = prevData.scenes.map(s => s.sceneNumber === scene.sceneNumber ? { ...s, imageUrl } : s);
        return { ...prevData, scenes: newScenes };
      });
      setImageGenerationStatus(prev => ({ ...prev, [scene.sceneNumber]: { isLoading: false, error: null } }));
    } catch (err) {
      setImageGenerationStatus(prev => ({ ...prev, [scene.sceneNumber]: { isLoading: false, error: err instanceof Error ? err.message : 'Lỗi không xác định' } }));
    }
  }, [scriptSettings]);

  
  const handleGenerateVideo = useCallback(async (scene: Scene) => {
      if (window.aistudio && !hasVeoApiKey) {
          try {
              await window.aistudio.openSelectKey();
              setHasVeoApiKey(true); 
          } catch (e) {
              setError("Bạn phải chọn một API key đã bật Veo để tạo video. Vui lòng tham khảo ai.google.dev/gemini-api/docs/billing để biết thêm thông tin.");
              return;
          }
      }
      
      setVideoGenerationStatus(prev => ({ ...prev, [scene.sceneNumber]: { isLoading: true, error: null } }));
      try {
        const videoUrl = await generateVideoForScene(scene, scriptSettings);
        setScriptData(prevData => {
          if (!prevData) return null;
          const newScenes = prevData.scenes.map(s => s.sceneNumber === scene.sceneNumber ? { ...s, videoUrl } : s);
          return { ...prevData, scenes: newScenes };
        });
        setVideoGenerationStatus(prev => ({ ...prev, [scene.sceneNumber]: { isLoading: false, error: null } }));
      } catch (err) {
        let errorMessage = err instanceof Error ? err.message : 'Lỗi tạo video không xác định';
        if (err instanceof Error && err.message.includes("Requested entity was not found")) {
            errorMessage = "API key của bạn không hợp lệ hoặc không có quyền truy cập Veo. Vui lòng chọn một key hợp lệ. Tham khảo ai.google.dev/gemini-api/docs/billing.";
            setHasVeoApiKey(false); // Reset key state
        }
        setVideoGenerationStatus(prev => ({ ...prev, [scene.sceneNumber]: { isLoading: false, error: errorMessage } }));
      }
  }, [scriptSettings, hasVeoApiKey]);
  

  const handleDownloadImage = (imageUrl: string, sceneNumber: number) => {
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = `scene_${sceneNumber}_image.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  
  const handleDownloadVideo = (videoUrl: string, sceneNumber: number) => {
    const a = document.createElement('a');
    a.href = videoUrl;
    a.download = `scene_${sceneNumber}_video.mp4`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };
  

  // --- Script Generation & File I/O ---
  const handleGenerateScript = useCallback(async () => {
    if (!storyIdea.trim()) {
      setError('Vui lòng nhập ý tưởng câu chuyện.');
      return;
    }
    if (numberOfScenes <= 0) {
      setError('Số lượng phân cảnh phải lớn hơn 0.');
      return;
    }
    setError(null);
    setIsLoading(true);
    setScriptData(null);
    setImageGenerationStatus({});
    setVideoGenerationStatus({});
    setGenerationProgressMessage('Bắt đầu quá trình tạo kịch bản...');
    
    try {
      const progressCallback = (message: string) => {
        setGenerationProgressMessage(message);
      };
      const data = await generateScript(storyIdea, characters, scriptSettings, numberOfScenes, progressCallback);
      setScriptData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi không xác định xảy ra.');
    } finally {
      setIsLoading(false);
      setGenerationProgressMessage(null);
    }
  }, [storyIdea, characters, scriptSettings, numberOfScenes]);

  const handleDeleteScript = () => {
    if (window.confirm('Bạn có chắc chắn muốn xóa toàn bộ kịch bản, ý tưởng và nhân vật không? Hành động này không thể hoàn tác.')) {
        setScriptData(null);
        setCharacters([]);
        characters.forEach(c => deleteCharacterDB(c.id)); // Clear from DB as well
        setStoryIdea('');
        setError(null);
        setScriptSettings(DEFAULT_SCRIPT_SETTINGS);
        setImageGenerationStatus({});
        setVideoGenerationStatus({});
    }
  };

  const handleDownloadJson = () => {
    if (!scriptData) return;
    const dataForDownload = {
        ...scriptData,
        scenes: scriptData.scenes.map(({ imageUrl, videoUrl, ...sceneWithoutMedia }) => sceneWithoutMedia)
    };
    const jsonString = JSON.stringify(dataForDownload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'script.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  
  const handleImportClick = () => fileInputRef.current?.click();

  const handleFileImport = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        if (typeof text !== 'string') throw new Error("File content is not readable text.");
        const data = JSON.parse(text);
        if (data && Array.isArray(data.scenes)) {
          setScriptData(data);
          setError(null);
        } else {
          throw new Error("Invalid script format. Must contain a 'scenes' array.");
        }
      } catch (err) {
        setError(err instanceof Error ? `Lỗi import: ${err.message}` : 'Không thể phân tích tệp JSON.');
      }
    };
    reader.onerror = () => setError("Lỗi khi đọc tệp.");
    reader.readAsText(file);
    event.target.value = '';
  };


  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans">
      <input type="file" ref={fileInputRef} onChange={handleFileImport} accept="application/json" className="hidden" />
      <div className="container mx-auto px-4 py-8">
        
        <header className="text-center mb-10">
          <h1 className="text-4xl md:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-600">
            Trình tạo kịch bản AI
          </h1>
          <p className="mt-2 text-lg text-gray-400">Biến ý tưởng của bạn thành kịch bản hoạt hình phong cách Pixar.</p>
        </header>

        <main>
          <div className="bg-gray-800 p-6 rounded-xl shadow-2xl border border-gray-700">
            {/* --- Tabs --- */}
            <div className="flex border-b border-gray-700 mb-6">
              <button onClick={() => setActiveTab('story')} className={`py-2 px-6 font-semibold transition-colors duration-200 rounded-t-lg ${activeTab === 'story' ? 'text-purple-400 border-b-2 border-purple-400 bg-gray-800' : 'text-gray-400 hover:text-white'}`}>Kịch bản</button>
              <button onClick={() => setActiveTab('characters')} className={`py-2 px-6 font-semibold transition-colors duration-200 rounded-t-lg ${activeTab === 'characters' ? 'text-purple-400 border-b-2 border-purple-400 bg-gray-800' : 'text-gray-400 hover:text-white'}`}>Nhân vật</button>
              <button onClick={() => setActiveTab('settings')} className={`py-2 px-6 font-semibold transition-colors duration-200 rounded-t-lg ${activeTab === 'settings' ? 'text-purple-400 border-b-2 border-purple-400 bg-gray-800' : 'text-gray-400 hover:text-white'}`}>Tùy chỉnh</button>
            </div>

            {/* --- Tab Content --- */}
            {activeTab === 'story' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-semibold mb-4 text-purple-300">1. Nhập ý tưởng câu chuyện</h2>
                  <textarea value={storyIdea} onChange={(e) => setStoryIdea(e.target.value)} placeholder="Ví dụ: Một chú chó robot nhỏ bé bị lạc trong một thành phố tương lai và cố gắng tìm đường về nhà..." className="w-full h-40 p-4 bg-gray-900 border-2 border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition duration-200 text-gray-200 resize-none" disabled={isLoading} />
                  {suggestedCharacters.length > 0 && (
                    <div className="mt-4 p-4 bg-gray-900/50 rounded-lg border border-gray-700">
                      <h3 className="text-lg font-semibold text-gray-300 mb-3">Nhân vật được đề xuất:</h3>
                      <div className="flex flex-wrap gap-2">
                        {suggestedCharacters.map(name => (
                          <button key={name} onClick={() => handleAddSuggestedCharacter(name)} className="bg-gray-700 hover:bg-purple-800 text-purple-300 font-medium py-1 px-3 rounded-full text-sm transition-colors flex items-center gap-1.5 group" title={`Thêm nhân vật ${name}`}>
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-purple-400 group-hover:text-white transition-colors" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" /></svg>
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-4">
                    <button onClick={handleGenerateScript} disabled={isLoading} className="flex-grow flex items-center justify-center bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold py-3 px-6 rounded-lg shadow-lg transition-all duration-300 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed">
                      {isLoading ? <><svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>{generationProgressMessage || 'Đang xử lý...'}</> : 'Tạo kịch bản'}
                    </button>
                    <button onClick={handleImportClick} disabled={isLoading} title="Import kịch bản từ tệp JSON" className="flex items-center justify-center bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 px-6 rounded-lg shadow-lg transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
                      Import
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'characters' && (
               <div>
                <h2 className="text-2xl font-semibold mb-4 text-purple-300">Quản lý nhân vật (Tùy chọn)</h2>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                    {characters.map(char => (
                        <CharacterCard key={char.id} character={char} onUpdate={updateCharacter} onRemove={removeCharacter} isLoading={isLoading} />
                    ))}
                </div>
                <button onClick={addCharacter} disabled={isLoading} className="mt-6 flex items-center gap-2 bg-gray-700 hover:bg-purple-800 text-purple-300 font-bold py-2 px-4 rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" /></svg>
                    Thêm nhân vật
                </button>
              </div>
            )}

            {activeTab === 'settings' && (
              <div>
                <h2 className="text-2xl font-semibold mb-4 text-purple-300">Tùy chỉnh yêu cầu kịch bản</h2>
                <div className="space-y-6">
                  <div>
                    <label htmlFor="sceneCount" className="block text-lg font-semibold mb-2 text-gray-300">Số lượng phân cảnh mong muốn</label>
                    <input
                      id="sceneCount"
                      type="number"
                      value={numberOfScenes}
                      onChange={(e) => setNumberOfScenes(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      placeholder="Ví dụ: 20"
                      className="w-full p-3 bg-gray-900 border-2 border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition duration-200 text-gray-200"
                      disabled={isLoading}
                    />
                  </div>
                  <div>
                    <label htmlFor="scriptStyle" className="block text-lg font-semibold mb-2 text-gray-300">Phong cách Video</label>
                    <input
                      id="scriptStyle"
                      type="text"
                      value={scriptSettings.style}
                      onChange={(e) => setScriptSettings(s => ({ ...s, style: e.target.value }))}
                      placeholder="Ví dụ: Hoạt hình 3D, anime, stop-motion..."
                      className="w-full p-3 bg-gray-900 border-2 border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition duration-200 text-gray-200"
                      disabled={isLoading}
                    />
                  </div>
                  <div>
                    <label htmlFor="charArchetypes" className="block text-lg font-semibold mb-2 text-gray-300">Mô-típ Nhân vật (Tùy chọn)</label>
                    <textarea
                      id="charArchetypes"
                      value={scriptSettings.characterArchetypes}
                      onChange={(e) => setScriptSettings(s => ({ ...s, characterArchetypes: e.target.value }))}
                      placeholder="Ví dụ: Nhân vật chính dũng cảm nhưng hơi ngốc nghếch. Phản diện thông minh, có chiều sâu..."
                      className="w-full h-28 p-3 bg-gray-900 border-2 border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition duration-200 text-gray-200 resize-y"
                      disabled={isLoading}
                    />
                  </div>
                  <div>
                    <label htmlFor="scriptReqs" className="block text-lg font-semibold mb-2 text-gray-300">Yêu cầu kịch bản chi tiết</label>
                    <textarea
                      id="scriptReqs"
                      value={scriptSettings.scriptRequirements}
                      onChange={(e) => setScriptSettings(s => ({ ...s, scriptRequirements: e.target.value }))}
                      placeholder="Mô tả các yêu cầu cụ thể về cấu trúc, độ dài, nội dung cho kịch bản..."
                      className="w-full h-48 p-3 bg-gray-900 border-2 border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition duration-200 text-gray-200 resize-y"
                      disabled={isLoading}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {(isLoading || error || scriptData) && (
            <div className="mt-10 bg-gray-800 p-6 rounded-xl shadow-2xl border border-gray-700 relative">
               <div className="flex justify-between items-start flex-wrap gap-4">
                    <h2 className="text-2xl font-semibold text-purple-300">Kết quả</h2>
                    {scriptData && (
                        <div className="flex items-center gap-2">
                            <ViewToggleButton isJsonView={isJsonView} onToggle={() => setIsJsonView(!isJsonView)} />
                            <button onClick={handleDownloadJson} title="Tải xuống JSON" className="bg-gray-700 hover:bg-green-700 text-white p-2 rounded-lg transition-colors"><svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg></button>
                            <button onClick={handleDeleteScript} title="Xóa tất cả" className="bg-gray-700 hover:bg-red-700 text-white p-2 rounded-lg transition-colors"><svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>
                        </div>
                    )}
                </div>
              {isLoading && <LoadingSpinner message={generationProgressMessage} />}
              {error && <ErrorDisplay message={error} />}
              {scriptData && (
                <div className="mt-4">
                  {isJsonView 
                    ? <ScriptJsonView data={scriptData} /> 
                    : <ScriptFormattedView 
                        data={scriptData} 
                        characters={characters}
                        onSceneUpdate={handleUpdateScene}
                        onGenerateImage={handleGenerateImage}
                        onDownloadImage={handleDownloadImage}
                        onZoomImage={setZoomedImageUrl}
                        imageGenerationStatus={imageGenerationStatus}
                        onGenerateVideo={handleGenerateVideo}
                        onDownloadVideo={handleDownloadVideo}
                        videoGenerationStatus={videoGenerationStatus}
                      />
                  }
                </div>
              )}
            </div>
          )}
        </main>
      </div>
       {zoomedImageUrl && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 animate-fade-in" onClick={() => setZoomedImageUrl(null)}>
            <button onClick={() => setZoomedImageUrl(null)} className="absolute top-4 right-4 text-white text-5xl font-light hover:text-gray-300 transition-colors" aria-label="Close zoomed image">&times;</button>
            <img src={zoomedImageUrl} alt="Zoomed view" className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}

export default App;