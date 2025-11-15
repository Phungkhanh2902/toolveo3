import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Scene, ScriptData, ScriptSettings, Character } from '../types';

const getGeminiService = () => {
  if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

const getCharacterPrompt = (characters: Character[], settings: ScriptSettings): string => {
    const definedCharacters = characters.filter(c => c.name && c.name.trim() !== '');

    if (definedCharacters.length === 0) {
        let prompt = 'Tự do sáng tạo tên nhân vật phù hợp với câu chuyện.';
        if (settings.characterArchetypes) {
            prompt += `\nLưu ý các mô-típ nhân vật sau: ${settings.characterArchetypes}`;
        }
        return prompt;
    }

    const characterDetails = definedCharacters.map(char => {
        let detail = `- **${char.name}**:`;
        if (char.description) detail += ` ${char.description}.`;
        if (char.costume) detail += ` Trang phục: ${char.costume}.`;
        // Ensure it's not just the name if other fields are empty
        if (detail.trim() === `- **${char.name}**:`) {
            return `- **${char.name}**`;
        }
        return detail;
    }).join('\n');

    let characterPrompt = `
Sử dụng các nhân vật sau với mô tả chi tiết của họ để xây dựng câu chuyện:
${characterDetails}

QUAN TRỌNG: Hãy đảm bảo các hành động, mô tả và tương tác của nhân vật trong kịch bản (đặc biệt là trong trường 'characterAction') phản ánh đúng những đặc điểm và trang phục đã được cung cấp. Tên của họ phải được đề cập khi họ xuất hiện.
    `;
      
    if (settings.characterArchetypes) {
      characterPrompt += `\nThêm vào đó, lưu ý các mô-típ nhân vật chung sau: ${settings.characterArchetypes}`;
    }
    return characterPrompt;
};

const SCRIPT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sceneNumber: { type: Type.INTEGER, description: "Số thứ tự của phân cảnh." },
          settingDetails: { type: Type.STRING, description: "Mô tả chi tiết bối cảnh, địa điểm diễn ra cảnh quay." },
          characterAction: { type: Type.STRING, description: "Mô tả hành động cực kỳ chi tiết của các nhân vật trong cảnh." },
          cameraShot: { type: Type.STRING, description: "Mô tả khung cảnh, góc quay, và chuyển động của máy quay." },
          mood: { type: Type.STRING, description: "Không khí, tâm trạng chủ đạo của cảnh quay (ví dụ: Vui vẻ, hồi hộp, ấm áp)." },
          audioCues: { type: Type.STRING, description: "Gợi ý về âm thanh, tiếng động, hoặc nhạc nền trong cảnh." },
          colorTone: { type: Type.STRING, description: "Tông màu chủ đạo của cảnh quay, theo phong cách được yêu cầu." },
        },
        required: ["sceneNumber", "settingDetails", "characterAction", "cameraShot", "mood", "audioCues", "colorTone"],
      },
    },
  },
  required: ["scenes"],
};

const OUTLINE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        outline: {
            type: Type.ARRAY,
            description: "Một mảng các chuỗi, mỗi chuỗi là một điểm trong dàn ý cho một phân cảnh.",
            items: { type: Type.STRING }
        }
    },
    required: ['outline']
};


const generateOutline = async (
    storyIdea: string, 
    characters: Character[], 
    settings: ScriptSettings, 
    numberOfScenes: number
): Promise<string[]> => {
    const ai = getGeminiService();
    const characterPrompt = getCharacterPrompt(characters, settings);
    const prompt = `
        Yêu cầu: Bạn là một nhà biên kịch tài năng. Dựa trên ý tưởng câu chuyện và các nhân vật, hãy tạo ra một dàn ý chi tiết cho một câu chuyện hoàn chỉnh.

        Ý tưởng câu chuyện: "${storyIdea}"
        
        QUY TẮC BẮT BUỘC:
        1.  **Dàn ý phải có chính xác ${numberOfScenes} điểm chính.** Mỗi điểm tương ứng với một phân cảnh.
        2.  Mỗi điểm trong dàn ý phải là một câu mô tả ngắn gọn nhưng đầy đủ về sự kiện chính xảy ra trong phân cảnh đó.
        3.  **Nhân vật:** ${characterPrompt}
        4.  **Phong cách & Yêu cầu:** ${settings.style}. ${settings.scriptRequirements}
        5.  **Định dạng đầu ra:** Chỉ trả về một đối tượng JSON duy nhất có thuộc tính "outline", là một mảng các chuỗi (string).
    `;

    const response = await ai.models.generateContent({
        model: "gemini-2.5-pro", // Use a more capable model for planning
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: OUTLINE_SCHEMA,
            temperature: 0.7,
        },
    });

    const jsonText = response.text.trim();
    const cleanedJsonText = jsonText.replace(/^```json\s*|```\s*$/g, '');
    const parsedData = JSON.parse(cleanedJsonText);
    
    if (parsedData && Array.isArray(parsedData.outline) && parsedData.outline.length > 0) {
        return parsedData.outline;
    } else {
        throw new Error("Không thể tạo dàn ý câu chuyện hợp lệ.");
    }
};

const generateScenesFromOutline = async (
    storyIdea: string, 
    characters: Character[], 
    settings: ScriptSettings, 
    fullOutline: string[], 
    outlineChunk: string[],
    startSceneNumber: number
): Promise<Scene[]> => {
    const ai = getGeminiService();
    const characterPrompt = getCharacterPrompt(characters, settings);

    const prompt = `
        Yêu cầu: Bạn là một nhà sáng tạo nội dung, một đạo diễn chuyên nghiệp. Dựa vào bối cảnh câu chuyện và **DÀN Ý TỔNG THỂ** dưới đây, hãy viết kịch bản chi tiết cho một **PHẦN** của câu chuyện.

        Ý tưởng câu chuyện: "${storyIdea}"

        **DÀN Ý TỔNG THỂ (để tham khảo và đảm bảo tính nhất quán):**
        ${fullOutline.map((point, index) => `${index + 1}. ${point}`).join('\n')}

        ---
        **PHẦN CẦN VIẾT CHI TIẾT (từ dàn ý):**
        ${outlineChunk.map((point, index) => `${startSceneNumber + index}. ${point}`).join('\n')}
        ---

        **QUY TẮC BẮT BUỘC:**
        1.  **Phong cách Video:** ${settings.style}
        2.  **Nhân vật:** ${characterPrompt}
        3.  **Yêu cầu Kịch bản:** ${settings.scriptRequirements}
        4.  **Định dạng đầu ra:**
            *   Chỉ trả về một đối tượng JSON duy nhất.
            *   Đối tượng JSON này phải chứa một thuộc tính là "scenes", là một mảng các đối tượng.
            *   Mỗi đối tượng trong mảng "scenes" phải tương ứng với một điểm trong "PHẦN CẦN VIẾT CHI TIẾT".
            *   Mỗi đối tượng phải có đầy đủ các trường được định nghĩa trong schema.
            *   Trường 'sceneNumber' phải bắt đầu từ ${startSceneNumber} và tăng dần.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: SCRIPT_SCHEMA,
        temperature: 0.8,
        topP: 0.95,
      },
    });

    const jsonText = response.text.trim();
    const cleanedJsonText = jsonText.replace(/^```json\s*|```\s*$/g, '');
    const parsedData = JSON.parse(cleanedJsonText);

    if (parsedData && Array.isArray(parsedData.scenes)) {
      return parsedData.scenes as Scene[];
    } else {
      throw new Error("Cấu trúc JSON không hợp lệ nhận được từ API khi tạo phân cảnh.");
    }
};

export const generateScript = async (
    storyIdea: string, 
    characters: Character[], 
    settings: ScriptSettings,
    numberOfScenes: number,
    progressCallback: (message: string) => void
): Promise<ScriptData> => {
  try {
    progressCallback('Đang tạo dàn ý câu chuyện...');
    const fullOutline = await generateOutline(storyIdea, characters, settings, numberOfScenes);

    progressCallback('Đã có dàn ý! Bắt đầu viết kịch bản chi tiết...');
    await new Promise(res => setTimeout(res, 1500)); // Short pause for user to read message

    const allScenes: Scene[] = [];
    const CHUNK_SIZE = 10; // Generate 10 scenes at a time for stability

    for (let i = 0; i < fullOutline.length; i += CHUNK_SIZE) {
        const chunk = fullOutline.slice(i, i + CHUNK_SIZE);
        const startNum = i + 1;
        const endNum = i + chunk.length;
        progressCallback(`Đang viết phân cảnh ${startNum}-${endNum} trên tổng số ${fullOutline.length}...`);

        const newScenes = await generateScenesFromOutline(storyIdea, characters, settings, fullOutline, chunk, startNum);
        allScenes.push(...newScenes);
    }

    // Post-processing: re-number scenes to ensure they are sequential and correct.
    const finalScenes = allScenes.map((scene, index) => ({
        ...scene,
        sceneNumber: index + 1,
    }));

    return { scenes: finalScenes };

  } catch (error) {
    console.error("Lỗi trong quá trình tạo kịch bản nhiều bước:", error);
    if (error instanceof Error) {
        throw new Error(`Không thể tạo kịch bản: ${error.message}`);
    }
    throw new Error("Đã xảy ra lỗi không xác định trong khi tạo kịch bản.");
  }
};


export const generateImageForScene = async (scene: Scene, charactersInScene: Character[], settings: ScriptSettings): Promise<string> => {
  try {
    const ai = getGeminiService();

    const imageParts: { inlineData: { mimeType: string; data: string } }[] = [];
    let referencePrompt = '';
    
    const charactersWithImages = charactersInScene.filter(c => c.imageUrl);

    if (charactersWithImages.length > 0) {
      referencePrompt = `\nSử dụng các hình ảnh tham khảo được cung cấp để đảm bảo tính nhất quán về ngoại hình của nhân vật.`;
      
      charactersWithImages.forEach(char => {
        const [header, base64Data] = char.imageUrl!.split(',');
        const mimeType = header.match(/:(.*?);/)![1];
        
        // Add a text hint to the main prompt for each character.
        referencePrompt += `\n- Hình ảnh tham khảo cho nhân vật "${char.name}" được cung cấp.`;
        
        imageParts.push({
          inlineData: {
            mimeType: mimeType,
            data: base64Data,
          },
        });
      });
    }

    let characterDetailsPrompt = '';
    if (charactersInScene.length > 0) {
        characterDetailsPrompt = '\n\nMÔ TẢ CHI TIẾT NHÂN VẬT ĐỂ GIỮ TÍNH NHẤT QUÁN:\n';
        charactersInScene.forEach(char => {
            let detail = `- **${char.name}**:`;
            if (char.description) detail += ` ${char.description}.`;
            if (char.costume) detail += ` Trang phục: ${char.costume}.`;
            if (detail.trim() !== `- **${char.name}**:`) {
                characterDetailsPrompt += detail + '\n';
            }
        });
        if (characterDetailsPrompt.trim() === 'MÔ TẢ CHI TIẾT NHÂN VẬT ĐỂ GIỮ TÍNH NHẤT QUÁN:') {
            characterDetailsPrompt = '';
        }
    }

    const characterNames = charactersInScene.map(c => c.name).filter(Boolean);
    let importantInstructions = '';
    if (characterNames.length > 0) {
        importantInstructions += `\n- Bức ảnh này chỉ nên chứa chính xác ${characterNames.length} nhân vật: ${characterNames.join(' và ')}. Đảm bảo mỗi nhân vật chỉ xuất hiện MỘT LẦN DUY NHẤT.`;
    }
    importantInstructions += `\n- Hãy tập trung vào việc thể hiện một KHOẢNH KHẮC DUY NHẤT, không phải một chuỗi hành động. Chọn khoảnh khắc ấn tượng nhất từ mô tả.`;

    const mainPrompt = `
      Tạo một hình ảnh theo phong cách: "${settings.style}".

      YÊU CẦU QUAN TRỌNG:${importantInstructions}
      ${characterDetailsPrompt}
      **TỐI ƯU HÓA CHO VIDEO:**
      - **Bố cục điện ảnh:** Hình ảnh phải trông giống như một khung hình từ một bộ phim, với bố cục và ánh sáng ấn tượng.
      - **Ngụ ý chuyển động:** Các nhân vật nên ở trong tư thế năng động hoặc giữa một hành động, thay vì đứng yên. Bắt lấy khoảnh khắc ngay trước, trong, hoặc ngay sau một hành động quan trọng để tạo cảm giác căng thẳng hoặc chuyển động.
      - **Để lại không gian:** Đảm bảo có một chút không gian xung quanh các nhân vật để cho phép máy quay lia hoặc các nhân vật di chuyển một chút trong video hoạt hình sau này.
      - **Tập trung rõ ràng:** Nhân vật chính và hành động phải là tiêu điểm rõ ràng của hình ảnh.

      Mô tả cảnh:
      - Bối cảnh: ${scene.settingDetails}.
      - Hành động & Khung cảnh: ${scene.characterAction}. ${scene.cameraShot}.
      - Tâm trạng: ${scene.mood}.
      - Tông màu: ${scene.colorTone}.
      ${referencePrompt}
      
      Chỉ tạo hình ảnh, không thêm bất kỳ văn bản nào vào hình.
    `;
    
    const parts = [{ text: mainPrompt }, ...imageParts];


    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: { parts },
      config: {
        responseModalities: [Modality.IMAGE],
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        const base64ImageBytes: string = part.inlineData.data;
        return `data:${part.inlineData.mimeType};base64,${base64ImageBytes}`;
      }
    }
    
    const responseText = response.text;
    if (responseText && responseText.trim()) {
        throw new Error(`Image generation failed. API returned: "${responseText.trim()}"`);
    }
    
    throw new Error("No image data found in API response.");

  } catch (error) {
    console.error("Error generating image:", error);
    if (error instanceof Error) {
        throw new Error(`Failed to generate image: ${error.message}`);
    }
    throw new Error("An unknown error occurred while generating the image.");
  }
};



export const generateVideoForScene = async (scene: Scene, settings: ScriptSettings): Promise<string> => {
  if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
  }
  if (!scene.imageUrl) {
    throw new Error("Scene must have a generated image to create a video.");
  }

  // Per documentation, create a new instance for Veo models to ensure latest key is used.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const prompt = `Animate this scene into a short, dynamic video clip based on the provided image.
  - Style: ${settings.style}.
  - Scene Details: ${scene.settingDetails}.
  - Action: ${scene.characterAction}.
  - Camera Shot: ${scene.cameraShot}.
  - Mood: ${scene.mood}.`;

  const [header, base64Data] = scene.imageUrl.split(',');
  if (!header || !base64Data) {
      throw new Error("Invalid image data URL format.");
  }
  const mimeTypeMatch = header.match(/:(.*?);/);
  if (!mimeTypeMatch || !mimeTypeMatch[1]) {
      throw new Error("Could not determine mime type from image data URL.");
  }
  const mimeType = mimeTypeMatch[1];


  let operation = await ai.models.generateVideos({
    model: 'veo-3.1-fast-generate-preview',
    prompt: prompt,
    image: {
      imageBytes: base64Data,
      mimeType: mimeType,
    },
    config: {
      numberOfVideos: 1,
      resolution: '720p',
      aspectRatio: '16:9'
    }
  });

  // Polling logic
  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 10000)); // Wait 10 seconds before polling again
    operation = await ai.operations.getVideosOperation({operation: operation});
  }

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!downloadLink) {
    throw new Error("Video generation completed, but no download link was found.");
  }
  
  return `${downloadLink}&key=${process.env.API_KEY}`;
};