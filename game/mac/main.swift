import AppKit
import WebKit

private let smoke = CommandLine.arguments.contains("--smoke-test")
private let fullHandler = "flashpointFullscreen"
private let testHandler = "flashpointSmoke"
private let bundleRoot = Bundle.main.resourceURL!.appendingPathComponent("Game", isDirectory: true)
private let startPage = bundleRoot.appendingPathComponent("index.html")

final class GameView: WKWebView {
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        menu.removeAllItems()
    }
}

// Escape belongs to the game while in full screen. The green window button,
// Control-Command-F and F toggle native full screen independently.
final class GameWindow: NSWindow {
    override func sendEvent(_ event: NSEvent) {
        if event.type == .keyDown && event.keyCode == 53 &&
            event.modifierFlags.isDisjoint(with: [.command, .option, .control]) {
            if !event.isARepeat, let page = contentView as? WKWebView {
                page.evaluateJavaScript("if (typeof input==='function') input('Escape')")
            }
            return
        }
        super.sendEvent(event)
    }
}

final class GameApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    var game: GameView!
    var window: GameWindow!
    private var finished = false
    private var inTransition = false
    private let renderWidths = [1600, 1920, 2560, 3840]
    private var renderWidth: Int {
        let width = UserDefaults.standard.integer(forKey: "renderWidth")
        if smoke { return 1920 }
        if renderWidths.contains(width) { return width }
        #if arch(arm64)
        return 2560
        #else
        return 1920
        #endif
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        let scripts = config.userContentController
        scripts.add(self, name: fullHandler)
        scripts.addUserScript(WKUserScript(source: "window.flashpointWidth = \(renderWidth);",
                                        injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // Keep this bridge deliberately narrow. The page cannot execute native
        // commands, read unrelated files or navigate to remote content.
        scripts.addUserScript(WKUserScript(source: """
            window.full = () => window.webkit.messageHandlers.flashpointFullscreen.postMessage("toggle");
            document.addEventListener('contextmenu', e => e.preventDefault());
            """, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        if smoke {
            scripts.add(self, name: testHandler)
            scripts.addUserScript(WKUserScript(source: """
                window.addEventListener("error", e => webkit.messageHandlers.flashpointSmoke.postMessage("FAIL " +
                  (e.message || "resource error") + " " + (e.filename || "") + ":" + e.lineno));
                window.addEventListener("unhandledrejection", e => webkit.messageHandlers.flashpointSmoke.postMessage("FAIL " + e.reason));
                """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            guard let url = Bundle.main.url(forResource: "smoke", withExtension: "js"),
                  let script = try? String(contentsOf: url, encoding: .utf8) else {
                fail("The smoke script is missing.")
                return
            }
            scripts.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
            DispatchQueue.main.asyncAfter(deadline: .now() + 190) { [weak self] in
                self?.fail("No result from the WebGL test within 190 seconds.")
            }
        }
        game = GameView(frame: .zero, configuration: config)
        game.navigationDelegate = self
        game.allowsBackForwardNavigationGestures = false
        game.allowsMagnification = false
        game.underPageBackgroundColor = .black
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1280, height: 720)
        let width = smoke ? CGFloat(928) : min(1440, floor(min(screen.width * 0.89, screen.height * 1.43)))
        window = GameWindow(contentRect: NSRect(x: 0, y: 0, width: width, height: width * 9 / 16),
             styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Flashpoint"
        window.minSize = NSSize(width: 720, height: 435)
        window.collectionBehavior = [.fullScreenPrimary]
        window.backgroundColor = .black
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.contentView = game
        window.center()
        installMenus()
        if smoke {
            // Keep the test view on screen without taking keyboard focus.
            // A covered background window can stop WebKit's frame callbacks.
            window.alphaValue = 0
            window.ignoresMouseEvents = true
            window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            window.level = .floating
            window.orderFrontRegardless()
        } else {
            window.makeKeyAndOrderFront(nil)
            window.makeFirstResponder(game)
            NSApp.activate(ignoringOtherApps: true)
            if !CommandLine.arguments.contains("--windowed") {
                DispatchQueue.main.async { self.toggleScreen() }
            }
        }
        game.loadFileURL(startPage, allowingReadAccessTo: bundleRoot)
    }

    private func installMenus() {
        let bar = NSMenu()
        func submenu(_ title: String) -> NSMenu {
            let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
            let menu = NSMenu(title: title)
            item.submenu = menu
            bar.addItem(item)
            return menu
        }
        let app = submenu("Flashpoint")
        app.addItem(withTitle: "About Flashpoint", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Hide Flashpoint", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "Quit Flashpoint", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        // Copy and paste are explicit user actions. The web view never
        // receives unrelated clipboard contents or native clipboard access.
        let edit = submenu("Edit")
        edit.addItem(withTitle: "Copy Invite", action: #selector(copyInvite), keyEquivalent: "c").target = self
        edit.addItem(withTitle: "Paste Invite", action: #selector(pasteInvite), keyEquivalent: "v").target = self

        let match = submenu("Game")
        match.addItem(withTitle: "Pause or Resume", action: #selector(togglePause), keyEquivalent: "p").target = self
        match.addItem(withTitle: "Mute or Unmute", action: #selector(toggleAudio), keyEquivalent: "n").target = self

        let graphics = submenu("Graphics")
        for width in renderWidths {
            let option = graphics.addItem(withTitle: "\(width) × \(width * 9 / 16)",
                                          action: #selector(resolution(_:)), keyEquivalent: "")
            option.target = self
            option.tag = width
            option.state = width == renderWidth ? .on : .off
        }

        let view = submenu("Window")
        let full = view.addItem(withTitle: "Toggle Full Screen", action: #selector(toggleScreen), keyEquivalent: "f")
        full.keyEquivalentModifierMask = [.command, .control]
        full.target = self
        view.addItem(withTitle: "Minimize", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "")
        view.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
    }

    @objc private func copyInvite() {
        game.evaluateJavaScript("Online.copyText()") { [weak self] result, _ in
            guard let value = result as? String, !value.isEmpty, value.utf8.count <= 65536 else { return }
            NSPasteboard.general.clearContents()
            if NSPasteboard.general.setString(value, forType: .string) {
                self?.game.evaluateJavaScript("Online.copied()")
            }
        }
    }

    @objc private func pasteInvite() {
        guard let raw = NSPasteboard.general.string(forType: .string), raw.utf8.count <= 65536 else { return }
        let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard value.hasPrefix("FP1-") || value.range(of: "^[A-Za-z2-9]{6}$", options: .regularExpression) != nil else { return }
        game.callAsyncJavaScript("Online.paste(code)", arguments: ["code": value], in: nil, in: .page, completionHandler: nil)
    }

    @objc private func resolution(_ sender: NSMenuItem) {
        guard renderWidths.contains(sender.tag) else { return }
        for item in sender.menu?.items ?? [] {
            item.state = item === sender ? .on : .off
        }
        UserDefaults.standard.set(sender.tag, forKey: "renderWidth")
        game.evaluateJavaScript("""
            window.flashpointWidth = \(sender.tag);
            window.dispatchEvent(new Event("resize"));
            """)
    }

    @objc private func togglePause() {
        game.evaluateJavaScript("""
            if (typeof ready !== 'undefined' && ready) {
                if (['fight','pause'].includes(screenName)) back();
                else if (screenName === 'movie') Film.toggle();
            }
            """)
    }

    @objc private func toggleAudio() {
        game.evaluateJavaScript("if (typeof toggleMute==='function') toggleMute()")
    }

    @objc private func toggleScreen() {
        if !inTransition { window.toggleFullScreen(nil) }
    }
    func windowWillEnterFullScreen(_ notification: Notification) { inTransition = true }
    func windowWillExitFullScreen(_ notification: Notification) { inTransition = true }
    func windowDidEnterFullScreen(_ notification: Notification) { inTransition = false }
    func windowDidExitFullScreen(_ notification: Notification) { inTransition = false }
    func windowDidFailToEnterFullScreen(_ window: NSWindow) { inTransition = false }
    func windowDidFailToExitFullScreen(_ window: NSWindow) { inTransition = false }

    func applicationWillResignActive(_ notification: Notification) {
        if !smoke { game?.evaluateJavaScript("window.dispatchEvent(new Event('blur'))") }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let value = message.body as? String else { return }
        if message.name == fullHandler && value == "toggle" { toggleScreen() }
        if smoke && message.name == testHandler && !finished {
            if value == "CHECK MUTE" {
                guard let item = NSApp.mainMenu?.item(withTitle: "Game")?.submenu?.item(withTitle: "Mute or Unmute"),
                      item.keyEquivalent == "n", let action = item.action,
                      NSApp.sendAction(action, to: item.target, from: item) else {
                    fail("Game menu mute shortcut missing")
                    return
                }
                game.evaluateJavaScript("window.menuMuted = muted")
                return
            }
            if value.hasPrefix("FAIL") { fail(value); return }
            print(value)
            fflush(stdout)
            if value.hasPrefix("PASS") {
                finished = true
                NSApp.terminate(nil)
            }
        }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.isFileURL,
              url.standardizedFileURL.path == startPage.standardizedFileURL.path,
              action.targetFrame?.isMainFrame == true else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        fail("The graphics process stopped. Please reopen Flashpoint.")
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }
    private func fail(_ detail: String) {
        guard !finished else { return }
        finished = true
        if smoke { fputs(detail+"\n", stderr); exit(1) }
        let alert = NSAlert()
        alert.messageText = "Could not start Flashpoint"
        alert.informativeText = detail
        alert.runModal()
        NSApp.terminate(nil)
    }
}

let application = NSApplication.shared
let gameApp = GameApp()
application.setActivationPolicy(smoke ? .accessory : .regular)
application.delegate = gameApp
application.run()
