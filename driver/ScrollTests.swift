// Moves the list with a finger while the app writes down where every row is (modules/ruler). Those numbers are judged.
import XCTest

final class ScrollTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.example.listscrolltest")
  /// The list's place, read once: finding it before every flick takes a slow Mac over a second.
  private var box = CGRect.zero
  /// What the finger's place is told against. Asked for through the app, every drag reads the whole list seven times,
  /// ten seconds on a slow Mac; the home screen is the same size and has little to read.
  private var hand = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  override func setUp() {
    continueAfterFailure = false
    app.launch()
    XCTAssert(list.waitForExistence(timeout: 60))
    for id in (ProcessInfo.processInfo.environment["PRESS"] ?? "").split(separator: ",") { press(String(id)) }
    sleep(2)
    box = list.frame
    let before = top
    drag(from: 0.4, to: 0.6, .slow)
    if top == before { hand = app }
    print("SAW the hand is \(hand === app ? "the app" : "the home screen")")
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
  /// Every row in the order assistive technology gets them. One read of the list: asking row by row takes minutes.
  private func listed() -> [(id: String, frame: CGRect)] {
    var next: [XCUIElementSnapshot] = (try? list.snapshot()).map { [$0] } ?? [], out: [(id: String, frame: CGRect)] = []
    while let one = next.popLast() {
      if one.identifier.hasPrefix("row-") { out.append((one.identifier, one.frame)) } else { next += one.children.reversed() }
    }
    return out
  }
  /// The rows wholly below the list's top edge, top to bottom.
  private func rows() -> [(id: String, frame: CGRect)] {
    listed().filter { $0.frame.minY > box.minY + 4 && $0.frame.minY < box.maxY }.sorted { $0.frame.minY < $1.frame.minY }
  }
  private var top: String { rows().first?.id ?? "none" }
  private func drag(from: CGFloat, to: CGFloat, _ speed: XCUIGestureVelocity, hold: TimeInterval = 0) {
    let at = { (y: CGFloat) in
      self.hand.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: self.box.midX, dy: self.box.minY + self.box.height * y))
    }
    at(from).press(forDuration: 0.02, thenDragTo: at(to), withVelocity: speed, thenHoldForDuration: hold)
  }
  private func back(_ times: Int, _ speed: XCUIGestureVelocity = .fast) { for _ in 0..<times { drag(from: 0.25, to: 0.9, speed) } }

  /// Flicks, hard flicks and slow drags in turn. The buttons say when a page lands: in a glide, under the finger, past the top.
  func testFlicks() {
    for n in 0..<24 {
      switch n % 3 {
      case 0: back(1)
      case 1: back(1, XCUIGestureVelocity(3000))
      default: drag(from: 0.3, to: 0.8, .slow)
      }
    }
    sleep(2)
    say("flicks")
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
    let (id, before) = (rows()[0].id, rows()[0].frame.minY)
    sleep(5)
    say("at rest: \(id) before \(before), after \(listed().first { $0.id == id }?.frame.minY ?? -1)")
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
  /// Pulled past the first day and held there while a page lands, then let go. The page lands once
  /// the list is 30 points past its top.
  func testPullPastTheTop() {
    press("offline")
    back(9, XCUIGestureVelocity(3000))
    let first = top
    press("bounce")
    press("retry")
    drag(from: 0.2, to: 0.8, .slow, hold: 3)
    sleep(2)
    say("pulled: first row \(first), then \(top)")
  }
  /// Down to the last day, held past it, and back.
  func testLastDay() {
    for _ in 0..<14 { drag(from: 0.9, to: 0.25, .fast) }
    drag(from: 0.8, to: 0.3, .default, hold: 2)
    sleep(2)
    say("last rows \(rows().suffix(2).map(\.id))")
    back(4)
    sleep(2)
    say("back, first row \(top)")
  }
  /// Newer days, out of sight below, grow while the list rests, glides, and is under the finger.
  func testNewerGrow() {
    back(4)
    sleep(2)
    press("grow-newer")
    sleep(5)
    say("newer days grew at rest")
    for _ in 0..<4 {
      press("grow-in-glide")
      back(2)
    }
    for _ in 0..<3 {
      press("grow-by-finger")
      drag(from: 0.3, to: 0.8, .slow)
    }
    sleep(2)
    say("newer days grew in a glide and under the finger")
  }
  /// Newer days grow under the finger while they are just out of sight, so the list still draws them.
  func testNewerGrowByFinger() {
    back(2, XCUIGestureVelocity(3000))
    for _ in 0..<6 {
      press("grow-by-finger")
      drag(from: 0.4, to: 0.7, .slow)
      drag(from: 0.7, to: 0.45, .slow)
    }
    sleep(2)
    say("newer days grew under the finger")
  }
  /// Many pages back, then all the way down again.
  func testLongWayBack() {
    back(20, XCUIGestureVelocity(3000))
    sleep(2)
    say("far back, first row \(top)")
    for _ in 0..<26 { drag(from: 0.9, to: 0.25, XCUIGestureVelocity(3000)) }
    sleep(2)
    say("down again, first row \(top)")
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
  private func tap(_ row: (id: String, frame: CGRect)) {
    hand.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: box.midX, dy: row.frame.minY + 14)).tap()
    sleep(2)
  }
  /// A row opens and closes, then one above it and one below it open in its place. The numbers say if the tapped one stayed.
  private func openSome(_ place: String) {
    let seen = rows().filter { $0.frame.height > 50 }
    guard seen.count > 4 else { return XCTFail("\(seen.count) rows") }
    tap(seen[3])
    say("\(place): opened \(seen[3].id)")
    tap(seen[3])
    tap(seen[3])
    tap(seen[1])
    let now = rows().filter { $0.frame.height > 50 }
    tap(now[min(3, now.count - 1)])
    tap(now[min(3, now.count - 1)])
    say("\(place): done")
  }
  func testOpenNewest() {
    for _ in 0..<14 { drag(from: 0.9, to: 0.25, .fast) }
    sleep(2)
    openSome("newest")
    let last = rows().last { $0.frame.height > 50 && $0.frame.minY < box.maxY - 40 }!
    tap(last)
    tap(last)
    back(2)
    for _ in 0..<4 { drag(from: 0.9, to: 0.25, .fast) }
    sleep(2)
    say("back at the last day")
  }
  func testOpenMiddle() {
    back(3)
    sleep(2)
    openSome("middle")
    back(1)
    sleep(2)
    openSome("further")
  }
  /// Many taps: a row that is late by one frame is late only now and then.
  func testOpenMany() {
    back(3)
    sleep(2)
    for _ in 0..<12 {
      let all = rows()
      let row = all[all.count / 2]
      tap(row)
      tap(rows().first { $0.id == row.id } ?? row)
    }
    for _ in 0..<6 {
      let all = rows()
      tap(all[all.count / 2 + 1])
      tap(all[all.count / 2 - 1])
    }
  }
  /// The open row is far off the screen, and no longer drawn, when another opens and closes it.
  func testOpenFar() {
    for _ in 0..<14 { drag(from: 0.9, to: 0.25, .fast) }
    sleep(2)
    let first = rows().filter { $0.frame.height > 50 }[3]
    tap(first)
    for pages in [4, 12, 4] {
      back(pages, XCUIGestureVelocity(3000))
      sleep(2)
      openSome("far")
    }
    for _ in 0..<20 { drag(from: 0.9, to: 0.25, .fast) }
    sleep(2)
    openSome("back")
  }
  /// The list opens on today: with nothing read yet, then twice with every page it read. Nobody touches it.
  func testOpenings() {
    for off in [false, true] {
      if off { press("mondays") }
      for plan in [42, 56, 70, 91, 133, 182] {
        press("plan-\(plan)")
        press("opened")
        sleep(4)
        say("\(plan)\(off ? " off" : "") first")
        for _ in 0..<2 {
          press("opened")
          press("opened")
          sleep(2)
        }
      }
    }
  }
  /// Down through every coming week and back up, with pages landing on the way.
  func testLaterWeeks() {
    press("plan-182")
    press("opened")
    sleep(1)
    for _ in 0..<14 { drag(from: 0.9, to: 0.25, .fast) }
    say("the newest end")
    for _ in 0..<14 { back(1) }
    say("back")
    press("opened")
    press("opened")
    for _ in 0..<6 { drag(from: 0.9, to: 0.4, .default) }
    say("opened again and moved")
  }
  /// Days opened while later weeks are still joining, and at the newest end.
  func testOpenAhead() {
    press("plan-91")
    press("opened")
    sleep(3)
    openSome("this week")
    for _ in 0..<3 {
      for _ in 0..<2 { drag(from: 0.9, to: 0.25, .fast) }
      sleep(1)
      openSome("later")
    }
    for _ in 0..<10 { drag(from: 0.9, to: 0.25, .fast) }
    sleep(2)
    openSome("newest")
  }
  /// Goes to a coming day, which must then stand at the top: forward, back, far, and as soon as the list opens.
  private func go(_ n: Int, _ how: String) {
    press("go-\(n)")
    // The furthest takes three pages, each 1.5 s when they are slow.
    sleep((ProcessInfo.processInfo.environment["PRESS"] ?? "").contains("slow") ? 9 : 4)
    let first = listed().filter { $0.frame.maxY > box.minY + 2 }.min { $0.frame.minY < $1.frame.minY }
    let end = listed().filter { $0.frame.minY < box.maxY }.max { $0.frame.minY < $1.frame.minY }
    let number = { (id: String?) in Int((id ?? "").split(separator: "-").last ?? "") ?? 0 }
    // What the list last said is in its middle: it must be on the screen, or a title made from it is wrong.
    let middle = Int(report.components(separatedBy: "middle ").last ?? "") ?? 0
    let told = middle >= number(first?.id) && middle <= number(end?.id)
    let day = 2547 + n, at = first.map { Int(($0.frame.minY - box.minY).rounded()) } ?? -999
    say("\(first?.id == "row-\(day)" && abs(at) <= 1 ? "THERE" : "ELSEWHERE")\(told ? "" : " MISTOLD") \(how) \(day): \(first?.id ?? "none") at \(at), down to \(end?.id ?? "none")")
  }
  func testGoAhead() {
    for off in [false, true] {
      if off { press("mondays") }
      for order in [[14, 42, 70, 98, 126, 168], [126, 98, 70, 42, 14], [98, 14, 126, 42]] {
        press("plan-182")
        press("opened")
        sleep(2)
        for n in order { go(n, off ? "off" : "on") }
        press("opened")
      }
      for n in [42, 70, 98] {
        press("plan-182")
        press("opened")
        go(n, "at once")
        press("opened")
      }
    }
  }
  func testOpenFirst() {
    for _ in 0..<60 where !report.contains("earlier end") { back(2, XCUIGestureVelocity(3000)) }
    back(6, XCUIGestureVelocity(3000))
    sleep(2)
    openSome("first")
    let first = rows()[0]
    tap(first)
    tap(first)
    say("first day \(first.id)")
    // The room that held it is gone once the list has moved on, and taking it back moves nothing.
    for _ in 0..<2 { drag(from: 0.8, to: 0.3, .fast) }
    back(4)
    sleep(2)
    say("back at the first day")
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
    let all = listed().map(\.id)
    let shown = rows().map(\.id)
    let order = all.filter(shown.contains)
    say("reading order \(order == shown ? "as on the screen" : order == shown.reversed() ? "REVERSED" : "MIXED") \(order)")
  }
}
