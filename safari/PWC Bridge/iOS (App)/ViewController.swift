//
//  ViewController.swift
//  iOS (App)
//

import UIKit
import WebKit

// The app only tells how to turn the extension on.
class ViewController: UIViewController {

    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()

        self.webView.loadFileURL(Bundle.main.url(forResource: "Main", withExtension: "html")!, allowingReadAccessTo: Bundle.main.resourceURL!)
    }

}
