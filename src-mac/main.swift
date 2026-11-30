import Cocoa
import WebKit
import AVFoundation
import Speech

// 原生 macOS 语音识别管理器（主线程安全 + 无麦克风防崩溃 + 错误回传）
class SpeechManager: NSObject {
    private let speechRecognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-CN"))
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private let audioEngine = AVAudioEngine()
    private var isStoppingManually = false
    private var latestTranscript = ""

    var onResult: ((String, Bool) -> Void)?
    var onError: ((String) -> Void)?

    func start() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.audioEngine.isRunning {
                self.stop()
                return
            }

            guard let recognizer = self.speechRecognizer, recognizer.isAvailable else {
                self.onError?("当前系统语音识别服务暂不可用，请检查系统听写设置")
                return
            }

            SFSpeechRecognizer.requestAuthorization { [weak self] status in
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    switch status {
                    case .authorized:
                        AVCaptureDevice.requestAccess(for: .audio) { granted in
                            DispatchQueue.main.async {
                                if granted {
                                    self.startAudioEngine()
                                } else {
                                    self.onError?("麦克风权限未开启，请在系统设置 -> 隐私与安全性 -> 麦克风中允许访问")
                                }
                            }
                        }
                    case .denied, .restricted:
                        self.onError?("语音识别权限未开启，请在系统设置 -> 隐私与安全性 -> 语音识别中允许访问")
                    case .notDetermined:
                        self.onError?("正在等待系统语音授权...")
                    @unknown default:
                        self.onError?("语音授权状态异常")
                    }
                }
            }
        }
    }

    private func startAudioEngine() {
        recognitionTask?.cancel()
        recognitionTask = nil
        isStoppingManually = false
        latestTranscript = ""

        guard let recognizer = speechRecognizer, recognizer.isAvailable else {
            onError?("语音识别引擎暂不可用")
            return
        }

        let inputNode = audioEngine.inputNode
        let recordingFormat = inputNode.outputFormat(forBus: 0)
        // 防御无麦克风输入设备导致 installTap 抛 NSException 闪退
        guard recordingFormat.sampleRate > 0 && recordingFormat.channelCount > 0 else {
            onError?("未检测到可用麦克风输入设备，请检查音频输入设置")
            return
        }

        recognitionRequest = SFSpeechAudioBufferRecognitionRequest()
        guard let recognitionRequest = recognitionRequest else {
            onError?("无法创建语音识别缓冲区")
            return
        }

        recognitionRequest.shouldReportPartialResults = true

        recognitionTask = recognizer.recognitionTask(with: recognitionRequest) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self = self else { return }
                var isFinal = false

                if let result = result {
                    let text = result.bestTranscription.formattedString
                    self.latestTranscript = text
                    isFinal = result.isFinal
                    self.onResult?(text, isFinal)
                }

                if let err = error {
                    let nsErr = err as NSError
                    let wasManual = self.isStoppingManually
                    self.cleanupEngine()
                    if wasManual {
                        if !self.latestTranscript.isEmpty {
                            self.onResult?(self.latestTranscript, true)
                        }
                    } else if nsErr.code != 216 && nsErr.code != 1110 {
                        // 忽略取消(216)与无声(1110)外的真实错误并通知前端解除录音态
                        self.onError?("语音识别异常：\(err.localizedDescription)")
                    } else {
                        self.onResult?(self.latestTranscript, true)
                    }
                } else if isFinal {
                    self.cleanupEngine()
                }
            }
        }

        inputNode.removeTap(onBus: 0)
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: recordingFormat) { [weak self] buffer, _ in
            self?.recognitionRequest?.append(buffer)
        }

        audioEngine.prepare()
        do {
            try audioEngine.start()
        } catch {
            cleanupEngine()
            onError?("麦克风录音引擎启动失败：\(error.localizedDescription)")
        }
    }

    func stop() {
        DispatchQueue.main.async {
            guard self.audioEngine.isRunning || self.recognitionTask != nil else { return }
            self.isStoppingManually = true
            if self.audioEngine.isRunning {
                self.audioEngine.stop()
                self.audioEngine.inputNode.removeTap(onBus: 0)
            }
            self.recognitionRequest?.endAudio()
            self.recognitionTask?.finish()
            let finalCopy = self.latestTranscript
            self.cleanupEngine()
            if !finalCopy.isEmpty {
                self.onResult?(finalCopy, true)
            }
        }
    }

    private func cleanupEngine() {
        if audioEngine.isRunning {
            audioEngine.stop()
            audioEngine.inputNode.removeTap(onBus: 0)
        }
        recognitionRequest?.endAudio()
        recognitionTask?.cancel()
        recognitionTask = nil
        recognitionRequest = nil
        isStoppingManually = false
    }
}

// 自定义离线 Scheme 处理器（补充 wav/mp3/webmanifest/ico MIME 与 Content-Length）
class LocalAppSchemeHandler: NSObject, WKURLSchemeHandler {
    private var baseDir: URL {
        if let distURL = Bundle.main.url(forResource: "dist", withExtension: nil) {
            return distURL
        }
        return Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/dist")
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else { return }
        var path = url.path
        if path.isEmpty || path == "/" {
            path = "/index.html"
        }
        let cleanRelative = path.hasPrefix("/") ? String(path.dropFirst()) : path
        let fileURL = baseDir.appendingPathComponent(cleanRelative)
        let lowerPath = path.lowercased()

        if let data = try? Data(contentsOf: fileURL) {
            let mimeType: String
            if lowerPath.hasSuffix(".html") { mimeType = "text/html; charset=utf-8" }
            else if lowerPath.hasSuffix(".js") || lowerPath.hasSuffix(".mjs") { mimeType = "text/javascript; charset=utf-8" }
            else if lowerPath.hasSuffix(".css") { mimeType = "text/css; charset=utf-8" }
            else if lowerPath.hasSuffix(".svg") { mimeType = "image/svg+xml" }
            else if lowerPath.hasSuffix(".json") { mimeType = "application/json" }
            else if lowerPath.hasSuffix(".webmanifest") { mimeType = "application/manifest+json" }
            else if lowerPath.hasSuffix(".png") { mimeType = "image/png" }
            else if lowerPath.hasSuffix(".ico") { mimeType = "image/x-icon" }
            else if lowerPath.hasSuffix(".wav") { mimeType = "audio/wav" }
            else if lowerPath.hasSuffix(".mp3") { mimeType = "audio/mpeg" }
            else if lowerPath.hasSuffix(".woff2") { mimeType = "font/woff2" }
            else { mimeType = "application/octet-stream" }

            let response = HTTPURLResponse(
                url: url,
                statusCode: 200,
                httpVersion: "HTTP/1.1",
                headerFields: [
                    "Content-Type": mimeType,
                    "Content-Length": "\(data.count)",
                    "Accept-Ranges": "bytes",
                    "Access-Control-Allow-Origin": "*",
                    "Cache-Control": "no-cache"
                ]
            )!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        } else {
            let response = HTTPURLResponse(
                url: url,
                statusCode: 404,
                httpVersion: "HTTP/1.1",
                headerFields: nil
            )!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didFinish()
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}

class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var webView: WKWebView!
    let schemeHandler = LocalAppSchemeHandler()
    let speechManager = SpeechManager()

    private func jsonEncodeString(_ value: String) -> String {
        if let data = try? JSONSerialization.data(withJSONObject: [value], options: []),
           let arrStr = String(data: data, encoding: .utf8),
           arrStr.count >= 2 {
            // 去掉外层 [ ]，得到合法的 JS 字符串字面量
            return String(arrStr.dropFirst().dropLast())
        }
        return "\"\""
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        if let iconURL = Bundle.main.url(forResource: "AppIcon", withExtension: "icns"),
           let iconImg = NSImage(contentsOf: iconURL) {
            NSApp.applicationIconImage = iconImg
        }

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.setURLSchemeHandler(schemeHandler, forURLScheme: "app")

        let webpagePrefs = WKWebpagePreferences()
        webpagePrefs.allowsContentJavaScript = true
        config.defaultWebpagePreferences = webpagePrefs

        config.userContentController.add(self, name: "nativeSpeech")
        config.userContentController.add(self, name: "windowDrag")
        config.userContentController.add(self, name: "saveFile")
        config.userContentController.add(self, name: "nativePrint")

        speechManager.onResult = { [weak self] text, isFinal in
            DispatchQueue.main.async {
                guard let self = self else { return }
                let encoded = self.jsonEncodeString(text)
                let js = "window.onNativeSpeechResult && window.onNativeSpeechResult(\(encoded), \(isFinal ? "true" : "false"));"
                self.webView.evaluateJavaScript(js, completionHandler: nil)
            }
        }

        speechManager.onError = { [weak self] errMsg in
            DispatchQueue.main.async {
                guard let self = self else { return }
                let encoded = self.jsonEncodeString(errMsg)
                let js = "window.onNativeSpeechError && window.onNativeSpeechError(\(encoded));"
                self.webView.evaluateJavaScript(js, completionHandler: nil)
            }
        }

        let screenRect = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1200, height: 800)
        let windowWidth: CGFloat = 1100
        let windowHeight: CGFloat = 750
        let windowRect = NSRect(
            x: (screenRect.width - windowWidth) / 2 + screenRect.minX,
            y: (screenRect.height - windowHeight) / 2 + screenRect.minY,
            width: windowWidth,
            height: windowHeight
        )

        window = NSWindow(
            contentRect: windowRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )

        window.title = "闪念清单 · 桌面版"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 850, height: 550)
        window.isReleasedWhenClosed = false
        window.isMovableByWindowBackground = false

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.setValue(false, forKey: "drawsBackground")

        window.contentView?.addSubview(webView)

        if let appURL = URL(string: "app://localhost/index.html") {
            webView.load(URLRequest(url: appURL))
        }

        setupMainMenu()

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.name {
        case "nativeSpeech":
            if let cmd = message.body as? String {
                if cmd == "start" {
                    speechManager.start()
                } else if cmd == "stop" {
                    speechManager.stop()
                }
            }
        case "windowDrag":
            if let cmd = message.body as? String {
                if cmd == "zoom" {
                    window.zoom(nil)
                } else if cmd == "drag", let ev = NSApp.currentEvent {
                    window.performDrag(with: ev)
                }
            }
        case "saveFile":
            if let dict = message.body as? [String: Any],
               let filename = dict["filename"] as? String,
               let content = dict["content"] as? String {
                saveTextFileNatively(filename: filename, content: content)
            }
        case "nativePrint":
            printCurrentWebView()
        default:
            break
        }
    }

    private func saveTextFileNatively(filename: String, content: String) {
        DispatchQueue.main.async {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = filename
            panel.canCreateDirectories = true
            panel.beginSheetModal(for: self.window) { response in
                if response == .OK, let targetURL = panel.url {
                    do {
                        try content.write(to: targetURL, atomically: true, encoding: .utf8)
                    } catch {
                        let alert = NSAlert()
                        alert.messageText = "保存文件失败"
                        alert.informativeText = error.localizedDescription
                        alert.alertStyle = .warning
                        alert.runModal()
                    }
                }
            }
        }
    }

    @objc private func printCurrentWebView() {
        DispatchQueue.main.async {
            let printInfo = NSPrintInfo.shared
            printInfo.horizontalPagination = .fit
            printInfo.verticalPagination = .automatic
            let op = self.webView.printOperation(with: printInfo)
            op.showsPrintPanel = true
            op.showsProgressPanel = true
            op.runModal(for: self.window, delegate: nil, didRun: nil, contextInfo: nil)
        }
    }

    // 拦截外部链接（window.open / target="_blank"），调用系统默认浏览器打开
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url,
           let scheme = url.scheme?.lowercased(),
           ["http", "https", "mailto"].contains(scheme) {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let url = navigationAction.request.url,
           let scheme = url.scheme?.lowercased(),
           ["http", "https", "mailto"].contains(scheme),
           navigationAction.navigationType == .linkActivated {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    @available(macOS 12.0, *)
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.grant)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = "提示"
        alert.informativeText = message
        alert.alertStyle = .informational
        alert.addButton(withTitle: "确定")
        alert.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = "确认"
        alert.informativeText = message
        alert.alertStyle = .warning
        alert.addButton(withTitle: "确定")
        alert.addButton(withTitle: "取消")
        let response = alert.runModal()
        completionHandler(response == .alertFirstButtonReturn)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = prompt
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.addButton(withTitle: "确定")
        alert.addButton(withTitle: "取消")
        let response = alert.runModal()
        if response == .alertFirstButtonReturn {
            completionHandler(input.stringValue)
        } else {
            completionHandler(nil)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenuItem.submenu = appMenu
        appMenu.addItem(withTitle: "关于 闪念清单", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "打印", action: #selector(printCurrentWebView), keyEquivalent: "p")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "隐藏 闪念清单", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = NSMenuItem(title: "隐藏其他", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(hideOthers)
        appMenu.addItem(withTitle: "显示全部", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "退出 闪念清单", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "编辑")
        editMenuItem.submenu = editMenu
        editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "复制", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "窗口")
        windowMenuItem.submenu = windowMenu
        windowMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowMenu.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")

        NSApp.mainMenu = mainMenu
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
