// Writes where every visible row is on the screen, once a frame, to Documents/ruler.csv. It reads the views iOS is about
// to draw, on the main thread, so no recorder or JavaScript delay is in the numbers.
import ExpoModulesCore
import UIKit

public final class RulerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Ruler")
    Function("start") { DispatchQueue.main.async { Ruler.shared.start() } }
    Function("mark") { (n: Int) in DispatchQueue.main.async { Ruler.shared.mark(n) } }
  }
}

final class Ruler: NSObject {
  static let shared = Ruler()
  private var link: CADisplayLink?
  private var file: FileHandle?
  private weak var list: UIScrollView?
  private var lines = ""
  private var frames = 0

  func start() {
    guard link == nil else { return }
    let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("ruler.csv")
    FileManager.default.createFile(atPath: url.path, contents: nil)
    file = try? FileHandle(forWritingTo: url)
    link = CADisplayLink(target: self, selector: #selector(tick))
    link?.add(to: .main, forMode: .common)
  }

  /// Row `n` was tapped: whatever happens from here on, its first line should stay.
  func mark(_ n: Int) { lines += String(format: "%.4f,tap,%d\n", CACurrentMediaTime(), n) }

  /// time, state (f and the finger's place on the screen, g glide, - neither), offset, content height, list top, list bottom, then number:top of each row
  @objc private func tick(_ link: CADisplayLink) {
    if list?.window == nil { list = find() }
    guard let list else { return }
    let frame = list.convert(list.bounds, to: nil)
    var rows: [(Int, CGFloat)] = []
    collect(list, 0, frame, &rows)
    let state = list.isTracking ? String(format: "f%.2f", list.panGestureRecognizer.location(in: nil).y) : list.isDecelerating ? "g" : "-"
    lines += String(format: "%.4f,%@,%.2f,%.2f,%.1f,%.1f", link.timestamp, state, list.contentOffset.y, list.contentSize.height, frame.minY, frame.maxY)
    for (n, y) in rows.sorted(by: { $0.1 < $1.1 }) { lines += String(format: ",%d:%.2f", n, y) }
    lines += "\n"
    frames += 1
    if frames % 60 == 0 {
      file?.write(Data(lines.utf8))
      lines = ""
    }
  }

  private func collect(_ view: UIView, _ depth: Int, _ frame: CGRect, _ rows: inout [(Int, CGFloat)]) {
    for child in view.subviews {
      if let id = child.accessibilityIdentifier, id.hasPrefix("row-"), let n = Int(id.dropFirst(4)) {
        let at = child.convert(child.bounds, to: nil)
        if at.maxY > frame.minY, at.minY < frame.maxY { rows.append((n, at.minY)) }
      } else if depth < 5 {
        collect(child, depth + 1, frame, &rows)
      }
    }
  }

  private func find() -> UIScrollView? {
    var next: [UIView] = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
    while let view = next.popLast() {
      if let scroll = view as? UIScrollView { return scroll }
      next += view.subviews
    }
    return nil
  }
}
