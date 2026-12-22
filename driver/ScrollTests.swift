// Moves the list with a finger while it is recorded. It reports what it saw; the recording is what is judged.
import XCTest

final class ScrollTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.example.listscrolltest")
  /// The list's place, read once: finding it before every flick takes a slow Mac over a second.
  private var box = CGRect.zero

  override func setUp() {
    continueAfterFailure = false
    app.launch()
    XCTAssert(list.waitForExistence(timeout: 60))
    for id in (ProcessInfo.processInfo.environment["PRESS"] ?? "").split(separator: ",") { press(String(id)) }
    sleep(2)
    box = list.frame
  }

  private var list: XCUIElement { find("list") }
  private func find(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  private func press(_ id: String) {
    let button = find(id)
    XCTAssert(button.waitForExistence(timeout: 60), id)
    button.tap()
  }
  private var report: String { app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Report'")).firstMatch.label }
  private func say(_ words: String) {
    print("SAW \(words). \(report)")
    let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    shot.name = String(words.prefix(40))
    shot.lifetime = .keepAlways
    add(shot)
  }
  private func listed() -> [XCUIElement] {
    list.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'row-'")).allElementsBoundByIndex
  }
  /// The rows wholly below the list's top edge, top to bottom.
  private func rows() -> [XCUIElement] {
    listed().filter { $0.frame.minY > box.minY + 4 && $0.frame.minY < box.maxY }.sorted { $0.frame.minY < $1.frame.minY }
  }
  private var top: String { rows().first?.identifier ?? "none" }
  private func drag(from: CGFloat, to: CGFloat, _ speed: XCUIGestureVelocity, hold: TimeInterval = 0) {
    let at = { (y: CGFloat) in
      self.app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: self.box.midX, dy: self.box.minY + self.box.height * y))
    }
    at(from).press(forDuration: 0.02, thenDragTo: at(to), withVelocity: speed, thenHoldForDuration: hold)
  }
  private func back(_ times: Int, _ speed: XCUIGestureVelocity = .fast) { for _ in 0..<times { drag(from: 0.25, to: 0.9, speed) } }

  /// Slow pages land in glides, under the finger and at the top.
  func testSlowFlicks() {
    press("slow")
    for n in 0..<24 { back(1, n % 3 == 2 ? XCUIGestureVelocity(3000) : .fast) }
    sleep(4)
    say("slow flicks")
  }
  func testSlowFinger() {
    press("slow")
    for _ in 0..<14 { drag(from: 0.3, to: 0.7, .slow) }
    sleep(4)
    say("slow finger")
  }
  func testQuickFlicks() {
    back(14)
    sleep(2)
    say("quick flicks")
  }
  /// Rows at rest while a slow page lands, by iOS's own frames.
  func testRest() {
    press("slow")
    for _ in 0..<12 where !report.contains("earlier reading") { back(1) }
    XCTAssert(report.contains("earlier reading"), "no page on its way")
    let row = rows()[0]
    let id = row.identifier
    let before = row.frame.minY
    sleep(5)
    say("at rest: \(id) before \(before), after \(find(id).frame.minY)")
  }
  /// Pages are refused, the days stay, and asking again brings them.
  func testRefused() {
    press("offline")
    back(8)
    sleep(2)
    say("refused, first row \(top)")
    press("quick")
    press("retry")
    sleep(2)
    say("asked again, first row \(top)")
    back(3)
    sleep(2)
  }
  /// Pulled past the first day and held there while a slow page lands, then let go.
  func testPullPastTheTop() {
    press("offline")
    back(9, XCUIGestureVelocity(3000))
    let first = top
    press("slow")
    press("retry")
    drag(from: 0.2, to: 0.8, .default, hold: 5)
    sleep(2)
    say("pulled: first row \(first), then \(top)")
  }
  /// Down to the last day, held past it, and back.
  func testLastDay() {
    for _ in 0..<14 { drag(from: 0.9, to: 0.25, .fast) }
    drag(from: 0.8, to: 0.3, .default, hold: 2)
    sleep(2)
    say("last rows \(rows().suffix(2).map(\.identifier))")
    back(4)
    sleep(2)
    say("back, first row \(top)")
  }
  /// Newer days, out of sight below, grow while the list rests, then while it glides.
  func testNewerGrow() {
    back(4)
    sleep(2)
    press("grow-newer")
    sleep(5)
    say("newer days grew at rest")
    press("grow-newer")
    back(6)
    sleep(2)
    say("newer days grew in a glide")
  }
  /// Earlier days, out of sight above, grow while the list rests.
  func testOlderGrow() {
    sleep(1)
    press("slow")
    back(3)
    sleep(5)
    for _ in 0..<5 { drag(from: 0.8, to: 0.3, .slow) }
    press("grow-older")
    sleep(5)
    say("earlier days grew at rest")
  }
  func testStatusBar() {
    for _ in 0..<3 { drag(from: 0.25, to: 0.9, .slow) }
    let before = top
    app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: app.frame.width / 4, dy: 20)).tap()
    sleep(3)
    say("status bar: first row \(before), then \(top)")
  }
  /// The order the rows are given to assistive technology against their order on the screen.
  func testReadingOrder() {
    let all = listed().map(\.identifier)
    let shown = rows().map(\.identifier)
    let order = all.filter(shown.contains)
    say("reading order \(order == shown ? "as on the screen" : order == shown.reversed() ? "REVERSED" : "MIXED") \(order)")
  }
}
