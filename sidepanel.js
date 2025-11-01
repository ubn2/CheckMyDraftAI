document.addEventListener('DOMContentLoaded', () => {

  // --- 1. Get references to all our HTML elements ---
  const rubricDropzone = document.getElementById('rubric-dropzone');
  const rubricUpload = document.getElementById('rubric-upload');
  const rubricText = document.getElementById('rubric-text');
  
  const proofreadBtn = document.getElementById('proofread-btn');
  
  const checkBtn = document.getElementById('check-btn');
  const feedbackOutput = document.getElementById('feedback-output');
  const modelStatus = document.getElementById('model-status');
  const scoreContainer = document.getElementById('score-container');
  const scoreValue = document.getElementById('score-value');
  
  const initContainer = document.getElementById('init-container');
  const initAiBtn = document.getElementById('init-ai-btn');
  const appContent = document.getElementById('app-content');

  const OUTPUT_LANGUAGE = 'en'; // default output language for model responses
  const promptBuilders =
    (typeof window !== 'undefined' && window.Prompts) ||
    (typeof self !== 'undefined' && self.Prompts) ||
    {};
  const { buildScorePrompt, buildProofreadFallbackPrompt } = promptBuilders;
  const LANGUAGE_MODEL_CAPABILITIES = {
    defaultOutputLanguage: OUTPUT_LANGUAGE,
    expectedInputs: [{ type: 'text', languages: [OUTPUT_LANGUAGE] }],
    expectedOutputs: [{ type: 'text', languages: [OUTPUT_LANGUAGE] }],
  };
  const AI_MODEL_OPTIONS = {
    ...LANGUAGE_MODEL_CAPABILITIES,
    outputLanguage: OUTPUT_LANGUAGE,
  };
  const PROOFREADER_OPTIONS = {
    defaultOutputLanguage: OUTPUT_LANGUAGE,
    expectedInputLanguages: [OUTPUT_LANGUAGE],
    expectedOutputLanguages: [OUTPUT_LANGUAGE],
  };
  let isModelReady = false;
  let aiSession = null;
  let proofreaderSession = null;
  let isProofreaderReady = false;
  let proofreaderAvailability = 'unknown';

  // --- 2. Helper function to show the main app ---
  function showMainApp() {
    initContainer.style.display = 'none';
    appContent.style.display = 'block';
    isModelReady = true;
    
    checkBtn.disabled = false;
    rubricText.disabled = false;
    rubricDropzone.classList.remove('disabled');
    rubricUpload.disabled = false;
    if (proofreadBtn) {
      proofreadBtn.disabled = false;
    }
    
    updateProofreaderButtonState();
    setModelReadyStatus();
  }

  // --- 3. Corrected function to check model status ---
  async function checkModelStatus() {
    checkBtn.disabled = true;
    rubricText.disabled = true;
    rubricDropzone.classList.add('disabled');
    rubricUpload.disabled = true;
    if (proofreadBtn) {
      proofreadBtn.disabled = true;
    }
    
    if (!('LanguageModel' in self)) {
        modelStatus.textContent = "❌ AI Features Not Supported by this browser.";
        modelStatus.className = "status-no";
        initContainer.style.display = 'none';
        return;
    }

    try {
      const availability = await LanguageModel.availability({
        ...LANGUAGE_MODEL_CAPABILITIES,
      });

      if (availability === 'available') {
        modelStatus.textContent = "✅ AI Model Ready";
        modelStatus.className = "status-ready";
        
        if (!aiSession) {
            aiSession = await LanguageModel.create({ ...AI_MODEL_OPTIONS });
        }
        showMainApp();

      } else if (availability === 'downloading' || availability === 'downloadable') {
        modelStatus.textContent = "⏳ AI Model Download Required";
        modelStatus.className = "status-downloading";
        initAiBtn.textContent = "Click to Download AI Model (~2GB)";
        initContainer.style.display = 'block'; 
        appContent.style.display = 'none'; 

      } else { // 'unavailable'
        modelStatus.textContent = "❌ AI Model Not Available on this device.";
        modelStatus.className = "status-no";
        initContainer.style.display = 'none';
      }
    } catch (e) {
      modelStatus.textContent = `Error checking model: ${e.message}`;
      modelStatus.className = "status-no";
      isModelReady = false;
    }
    
    await refreshProofreaderAvailability();
    updateProofreaderButtonState();
  }
  
  // --- 4. Click listener for the Initialize button ---
  initAiBtn.addEventListener('click', async () => {
    if (!aiSession) {
        try {
            initAiBtn.textContent = "Downloading... please wait.";
            initAiBtn.disabled = true;
            
            aiSession = await LanguageModel.create({
              ...AI_MODEL_OPTIONS,
              monitor: (m) => {
                  m.addEventListener('downloadprogress', (e) => {
                      if (e.loaded === 1) {
                           modelStatus.textContent = "⏳ Model downloaded. Loading into memory...";
                           initAiBtn.textContent = "Loading AI Model...";
                      } else {
                          const percent = Math.round(e.loaded * 100);
                          initAiBtn.textContent = `Downloading... ${percent}%`;
                      }
                  });
              },
            });

            if ('Proofreader' in self) {
              try {
                await ensureProofreaderSession({
                  onProgress: (percent) => {
                    initAiBtn.textContent = `Downloading Proofreader... ${percent}%`;
                  },
                });
              } catch (error) {
                console.error('Proofreader initialization error:', error);
              }
            }

            modelStatus.textContent = "✅ AI Model Ready";
            modelStatus.className = "status-ready";
            showMainApp();
            initAiBtn.textContent = "Initialize AI Model";

        } catch (e) {
            modelStatus.textContent = `Error initializing model: ${e.message}`;
            modelStatus.className = "status-no";
            initAiBtn.textContent = "Download Failed. Reload?";
            initAiBtn.disabled = false;
        }
    }
  });

  // --- 6. On-Device File Upload Logic ---
  rubricDropzone.addEventListener('click', () => {
    if (isModelReady) {
      rubricUpload.click();
    } else {
      feedbackOutput.textContent = "Initialize the AI model before uploading a rubric.";
    }
  });

  ['dragenter', 'dragover'].forEach((eventName) => {
    rubricDropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      if (!isModelReady) {
        return;
      }
      rubricDropzone.classList.add('dragover');
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    });
  });

  ['dragleave', 'drop'].forEach((eventName) => {
    rubricDropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      rubricDropzone.classList.remove('dragover');
    });
  });

  rubricDropzone.addEventListener('drop', async (event) => {
    if (!isModelReady) {
      return;
    }
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      await handleRubricFile(file);
    }
  });

  rubricUpload.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (file) {
      await handleRubricFile(file);
    }
    // Reset input so same file can be re-selected if needed.
    event.target.value = '';
  });

  async function handleRubricFile(file) {
    const fileName = file.name || '';
    const lowerName = fileName.toLowerCase();

    if (!isModelReady) {
      feedbackOutput.textContent = "Initialize the AI model before uploading a rubric.";
      return;
    }

    try {
      if (file.type === 'text/plain' || lowerName.endsWith('.txt')) {
        rubricText.value = await readTextFile(file);
        return;
      }

      if (file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
        rubricText.value = "Extracting text from PDF...";
        const text = await extractTextFromPdf(file);
        rubricText.value = text && text.trim()
          ? text.trim()
          : "Unable to extract readable text from the PDF. Please try another file.";
        return;
      }

      rubricText.value = "Error: Unsupported file type. Please upload a .txt or .pdf file.";
    } catch (error) {
      console.error('Rubric file load error:', error);
      rubricText.value = `Error reading file: ${error.message || error}`;
    }
  }

  function readTextFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => resolve(event.target?.result || '');
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsText(file);
    });
  }

  async function extractTextFromPdf(file) {
    if (typeof pdfjsLib === 'undefined' || !pdfjsLib.getDocument) {
      throw new Error('PDF support is not available in this extension build.');
    }

    const arrayBuffer = await file.arrayBuffer();

    if (pdfjsLib.GlobalWorkerOptions) {
      const currentWorkerSrc = pdfjsLib.GlobalWorkerOptions.workerSrc;
      if (!currentWorkerSrc && typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('libs/pdfjs/build/pdf.worker.mjs');
      }
    }

    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDocument = await loadingTask.promise;

    try {
      const fragments = [];

      for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber++) {
        const page = await pdfDocument.getPage(pageNumber);
        const content = await page.getTextContent();
        const pageText = content.items.map(item => item.str).join(' ').trim();
        if (pageText) {
          fragments.push(pageText);
        }
      }

      const combined = fragments.join('\n\n').trim();
      if (!combined) {
        throw new Error('No readable text found in the PDF.');
      }

      return combined;
    } finally {
      if (typeof pdfDocument.destroy === 'function') {
        pdfDocument.destroy();
      } else if (typeof pdfDocument.cleanup === 'function') {
        pdfDocument.cleanup();
      }
    }
  }

  function getPageTextInFrame() {
    // Check *first* if we are on Google Docs.
    // The main doc is in a body with class "docs-text-body"
    const gdocsBody = document.querySelector('body.docs-text-body');
    if (gdocsBody) {
      return { text: gdocsBody.innerText, isGDocs: true };
    }
    
    // If we are in the top frame, return nothing (it's junk)
    if (window.self === window.top) {
        return { text: document.body.innerText, isGDocs: false };
    }
    
    // If we're in another iframe, just send our text
    return { text: document.body.innerText, isGDocs: false };
  }
  
  async function getActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab || null;
  }

  async function retrieveDraftFromPage() {
    const tab = await getActiveTab();
    if (!tab) {
      throw new Error('No active tab found.');
    }

    const gdocResult = await fetchGoogleDocContent(tab.id);
    if (gdocResult) {
      if (gdocResult.error) {
        throw new Error(gdocResult.error);
      }
      if (!gdocResult.text || !gdocResult.text.trim()) {
        throw new Error('Google Docs export returned no content.');
      }
      return gdocResult.text;
    }

    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: getPageTextInFrame,
      });

      let text = '';

      const gdocsFrame = results.find(frame => frame.result && frame.result.isGDocs);
      if (gdocsFrame && gdocsFrame.result && gdocsFrame.result.text) {
        text = gdocsFrame.result.text;
      } else {
        for (const frameResult of results) {
          if (!frameResult.result || !frameResult.result.text) continue;
          if (frameResult.result.text.length > text.length) {
            text = frameResult.result.text;
          }
        }
      }

      if (!text || !text.trim()) {
        throw new Error('No readable text found on this page.');
      }

      return text;
    } catch (error) {
      throw new Error(error.message || 'Cannot access this page.');
    }
  }

  async function getSelectionFromPage() {
    const tab = await getActiveTab();
    if (!tab) {
      throw new Error('No active tab found.');
    }

    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: getSelectedTextInFrame,
        world: 'MAIN',
      });

      const textResult = results.find(frame => frame.result && frame.result.text && frame.result.text.trim().length > 0);
      if (textResult && textResult.result) {
        return { text: textResult.result.text, isDocs: false };
      }

      const docInfo = await detectGoogleDoc(tab.id);
      return { text: '', isDocs: !!docInfo.isDocs };
    } catch (error) {
      console.error('Selection retrieval failed:', error);
      return { text: '', isDocs: false, error: error.message };
    }
  }
  
  async function refreshProofreaderAvailability() {
    if (!proofreadBtn) {
      proofreaderAvailability = 'unsupported';
      return;
    }
    if (!('Proofreader' in self)) {
      proofreaderAvailability = 'unsupported';
      return;
    }
    try {
      proofreaderAvailability = await Proofreader.availability();
    } catch (error) {
      proofreaderAvailability = 'error';
      console.error('Proofreader availability check failed:', error);
    }
    isProofreaderReady = proofreaderAvailability === 'available' && !!proofreaderSession;
  }

  function updateProofreaderButtonState() {
    if (!proofreadBtn) {
      return;
    }
    if (!isModelReady) {
      proofreadBtn.disabled = true;
      proofreadBtn.title = "Initialize the AI tools before proofreading.";
      return;
    }
    if (!('Proofreader' in self)) {
      proofreadBtn.disabled = !aiSession;
      proofreadBtn.title = aiSession
        ? "Proofreader API unavailable — using fallback proofreading."
        : "AI Model is not ready.";
      return;
    }
    if (proofreaderAvailability === 'unavailable') {
      proofreadBtn.disabled = true;
      proofreadBtn.title = "Proofreader model is unavailable on this device.";
      return;
    }
    if (proofreaderAvailability === 'error') {
      proofreadBtn.disabled = true;
      proofreadBtn.title = "Unable to check proofreader availability.";
      return;
    }
    proofreadBtn.disabled = false;
    proofreadBtn.title = "";
  }

  function setModelReadyStatus() {
    if (!isModelReady) {
      return;
    }
    if (isProofreaderReady || proofreaderAvailability === 'available') {
      modelStatus.textContent = "✅ AI Tools Ready";
    } else {
      modelStatus.textContent = "✅ AI Model Ready";
    }
    modelStatus.className = "status-ready";
  }

  function createFeedbackParagraph(text, className) {
    const paragraph = document.createElement('p');
    if (className) {
      paragraph.className = className;
    }
    paragraph.textContent = text;
    return paragraph;
  }

  function renderHowToImprove(feedbackText) {
    const normalized = (feedbackText || '').trim();
    if (!normalized) {
      feedbackOutput.innerHTML = '';
      feedbackOutput.appendChild(createFeedbackParagraph("No improvement suggestions returned.", "feedback-message"));
      return;
    }

    const lines = normalized
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean);

    const bulletRegex = /^([-*•]|(\d+\.))\s+/;
    const bulletItems = [];
    const notes = [];

    lines.forEach(line => {
      if (bulletRegex.test(line)) {
        const itemText = line.replace(bulletRegex, '').trim();
        if (itemText) {
          bulletItems.push(itemText);
        }
      } else {
        notes.push(line);
      }
    });

    feedbackOutput.innerHTML = '';

    notes.forEach(note => {
      feedbackOutput.appendChild(createFeedbackParagraph(note, 'feedback-note'));
    });

    if (bulletItems.length) {
      const list = document.createElement('ul');
      list.className = 'feedback-list';

      bulletItems.forEach((item, index) => {
        const listItem = document.createElement('li');
        listItem.className = 'feedback-item';

        const badge = document.createElement('span');
        badge.className = 'feedback-badge';
        badge.textContent = String(index + 1);
        badge.setAttribute('aria-hidden', 'true');

        const textSpan = document.createElement('span');
        textSpan.className = 'feedback-text';
        textSpan.textContent = item;

        listItem.appendChild(badge);
        listItem.appendChild(textSpan);
        list.appendChild(listItem);
      });

      feedbackOutput.appendChild(list);
    }

    if (!feedbackOutput.children.length) {
      feedbackOutput.appendChild(createFeedbackParagraph(normalized, 'feedback-message'));
    }
  }
  
  // --- Helper: Determine if the active tab is a Google Doc ---
  async function detectGoogleDoc(tabId) {
    try {
      const [pageInfo] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          const isDocsPage =
            location.hostname === 'docs.google.com' &&
            location.pathname.includes('/document/');
          if (!isDocsPage) {
            return { isDocs: false };
          }
          const match = location.pathname.match(/\/document\/d\/([^/]+)/);
          return { isDocs: true, docId: match ? match[1] : null };
        },
        world: 'MAIN',
      });
      return pageInfo?.result || { isDocs: false };
    } catch (error) {
      console.error('Google Docs detection failed:', error);
      return { isDocs: false };
    }
  }

  // --- Helper: Dedicated Google Docs extractor ---
  async function fetchGoogleDocContent(tabId) {
    const info = await detectGoogleDoc(tabId);
    if (!info?.isDocs) {
      return null;
    }
    if (!info.docId) {
      return { error: 'Could not determine Google Doc ID from the URL.' };
    }

    try {
      const response = await fetch(`https://docs.google.com/document/d/${info.docId}/export?format=txt`, {
        credentials: 'include',
      });
      if (!response.ok) {
        return { error: `Google Docs export failed (${response.status}).` };
      }

      const text = await response.text();
      if (!text.trim()) {
        return { error: 'Google Docs export returned no content.' };
      }

      return { text };
    } catch (error) {
      console.error('Google Docs fetch error:', error);
      return { error: error.message || 'Unknown Google Docs error.' };
    }
  }
  
  async function ensureProofreaderSession(options = {}) {
    if (!('Proofreader' in self)) {
      throw new Error('Proofreader API not supported in this browser.');
    }
    if (proofreaderSession) {
      return proofreaderSession;
    }

    try {
      proofreaderAvailability = await Proofreader.availability();
    } catch (error) {
      proofreaderAvailability = 'error';
      updateProofreaderButtonState();
      throw new Error(error.message || 'Unable to check proofreader availability.');
    }

    if (proofreaderAvailability === 'unavailable') {
      updateProofreaderButtonState();
      throw new Error('Proofreader model is unavailable on this device.');
    }

    const previousStatusText = modelStatus.textContent;
    const previousStatusClass = modelStatus.className;

    try {
      const session = await Proofreader.create({
        ...PROOFREADER_OPTIONS,
        monitor(monitor) {
          monitor.addEventListener('downloadprogress', (event) => {
            const percent = Math.round((event.loaded || 0) * 100);
            modelStatus.textContent = `⏳ Downloading Proofreader... ${percent}%`;
            modelStatus.className = "status-downloading";
            if (typeof options.onProgress === 'function') {
              options.onProgress(percent);
            }
          });
        },
      });

      proofreaderSession = session;
      proofreaderAvailability = 'available';
      isProofreaderReady = true;
      setModelReadyStatus();
      updateProofreaderButtonState();
      return proofreaderSession;
    } catch (error) {
      modelStatus.textContent = previousStatusText;
      modelStatus.className = previousStatusClass;
      proofreaderAvailability = 'unknown';
      isProofreaderReady = false;
      updateProofreaderButtonState();
      throw error;
    }
  }
  
  // --- Helper: Selection extractor executed inside the page ---
  function getSelectedTextInFrame() {
    try {
      const selection = window.getSelection ? window.getSelection() : null;
      if (selection && selection.rangeCount > 0) {
        let text = selection.toString();
        if (!text) {
          let buffer = '';
          for (let i = 0; i < selection.rangeCount; i++) {
            const range = selection.getRangeAt(i);
            const container = document.createElement('div');
            container.appendChild(range.cloneContents());
            buffer += container.innerText || container.textContent || '';
          }
          text = buffer;
        }
        if (text && text.trim()) {
          return { text };
        }
      }

      const active = document.activeElement;
      if (!active) {
        return null;
      }

      const tagName = active.tagName ? active.tagName.toLowerCase() : '';
      if (tagName === 'textarea' || (tagName === 'input' && /^(text|search|tel|url|email|password)$/i.test(active.type))) {
        const start = active.selectionStart;
        const end = active.selectionEnd;
        if (typeof start === 'number' && typeof end === 'number' && start !== end) {
          return { text: active.value.slice(start, end) };
        }
        return null;
      }

      if (active.isContentEditable) {
        const editableSelection =
          active.ownerDocument && active.ownerDocument.getSelection ? active.ownerDocument.getSelection() : null;
        if (editableSelection && editableSelection.rangeCount > 0) {
          let text = editableSelection.toString();
          if (!text) {
            let buffer = '';
            for (let i = 0; i < editableSelection.rangeCount; i++) {
              const container = active.ownerDocument.createElement('div');
              container.appendChild(editableSelection.getRangeAt(i).cloneContents());
              buffer += container.innerText || container.textContent || '';
            }
            text = buffer;
          }
          if (text && text.trim()) {
            return { text };
          }
        }
      }

      return null;
    } catch (err) {
      return { error: err.message || 'Selection extraction failed.' };
    }
  }
  
  
  function proofreadWithFallback(draft) {
    const prompt = buildProofreadFallbackPrompt
      ? buildProofreadFallbackPrompt({ draft })
      : `Proofread and correct the following draft:\n${draft}`;
    return aiSession?.prompt(prompt, { outputLanguage: OUTPUT_LANGUAGE });
  }

  // --- 8. The "Rubric Check" (Prompt API) ---
  if (proofreadBtn) {
    proofreadBtn.addEventListener('click', async () => {
      if (!isModelReady || !aiSession) {
        feedbackOutput.textContent = "AI Model is not ready. Please see status above.";
        return;
      }
      scoreContainer.style.display = 'none';

      proofreadBtn.disabled = true;

      let draft;
      try {
        feedbackOutput.textContent = "Gathering page text...";
        draft = await retrieveDraftFromPage();
      } catch (error) {
        feedbackOutput.textContent = `Proofreader error: ${error.message}`;
        proofreadBtn.disabled = false;
        updateProofreaderButtonState();
        return;
      }

      feedbackOutput.textContent = "Proofreading...";

      if (!('Proofreader' in self)) {
        try {
          const response = await proofreadWithFallback(draft);
          feedbackOutput.textContent = `Proofread Suggestions:\n\n${response}`;
        } catch (error) {
          console.error('Fallback proofreader error:', error);
          feedbackOutput.textContent = `Proofreader error: ${error.message || error}`;
        }
        proofreadBtn.disabled = false;
        updateProofreaderButtonState();
        return;
      }

      try {
        const session = await ensureProofreaderSession();
        const result = await session.proofread(draft, { outputLanguage: OUTPUT_LANGUAGE });
        if (result?.corrected) {
          const correctionCount = Array.isArray(result?.corrections) ? result.corrections.length : 0;
          const plural = correctionCount === 1 ? '' : 's';
          const summary =
            correctionCount > 0
              ? `Proofread complete: ${correctionCount} correction${plural} applied.`
              : "Proofread complete: no corrections found.";
          feedbackOutput.textContent = `${summary}\n\n${result.corrected}`;
        } else {
          feedbackOutput.textContent = "Proofread complete: no corrections found.";
        }
      } catch (error) {
        console.error('Proofreader error:', error);
        feedbackOutput.textContent = `Proofreader error: ${error.message || error}`;
      }

      proofreadBtn.disabled = false;
      updateProofreaderButtonState();
    });
  }

  checkBtn.addEventListener('click', async () => {
    if (!isModelReady || !aiSession) {
      feedbackOutput.textContent = "AI Model is not ready. Please see status above.";
      return;
    }
    const rubric = rubricText.value;
    if (!rubric || !rubric.trim()) {
      feedbackOutput.textContent = "Please add a rubric before scoring.";
      return;
    }

    let draft;
    try {
      feedbackOutput.textContent = "Gathering page text...";
      draft = await retrieveDraftFromPage();
    } catch (error) {
      feedbackOutput.textContent = `Error retrieving page text: ${error.message}`;
      return;
    }

    feedbackOutput.textContent = "Thinking... (This uses the on-device AI)";
    scoreContainer.style.display = 'none'; 
    checkBtn.disabled = true;

    try {
      const prompt = buildScorePrompt
        ? buildScorePrompt({ rubric, draft })
        : `
          SCORE ONLY: Provide SCORE and checklist.
          Rubric:
          ${rubric}

          Draft:
          ${draft}
        `;
      
      const fullResponse = await aiSession.prompt(prompt, { outputLanguage: OUTPUT_LANGUAGE });
      parseScoreAndFeedback(fullResponse);

    } catch (e) {
      console.error("AI error:", e);
      feedbackOutput.textContent = `Error: ${e.message}`;
    }
    checkBtn.disabled = false;
  });
  
  function parseScoreAndFeedback(response) {
    const scoreRegex = /SCORE: (\d+)\/100/i;
    const match = response.match(scoreRegex);

    if (match && match[1]) {
      const score = match[1];
      scoreValue.textContent = `${score}/100`;
      scoreContainer.style.display = 'block'; 
      
      const scoreEndIndex = typeof match.index === 'number' ? match.index + match[0].length : match[0].length;
      const feedback = response.substring(scoreEndIndex).trim();
      renderHowToImprove(feedback);
    } else {
      scoreContainer.style.display = 'none';
      feedbackOutput.textContent = "Could not parse score. AI response: \n\n" + response;
    }
  }

  // --- 9. Run the initial checks when the panel loads ---
  checkModelStatus();

});
