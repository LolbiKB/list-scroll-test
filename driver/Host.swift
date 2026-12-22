// Xcode wants an app beside a UI test. The app under test is the installed one, not this.
import SwiftUI

@main struct Host: App {
  var body: some Scene { WindowGroup { Text("Driver") } }
}
