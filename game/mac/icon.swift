import AppKit

// An original three-bladed seal on a midnight lacquer ground. Paint each
// resolution separately to retain hard highlights and the ring at small sizes.
func pigment(_ x: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(x >> 16) / 255,
            green: CGFloat((x >> 8) & 255) / 255,
            blue: CGFloat(x & 255) / 255, alpha: 1)
}
func stroke(_ path: NSBezierPath, _ color: Int, _ thickness: CGFloat) {
    pigment(color).setStroke()
    path.lineJoinStyle = .round
    path.lineWidth = thickness
    path.stroke()
}
@discardableResult
func paint(_ color: Int, _ p: CGFloat...) -> NSBezierPath {
    let path = NSBezierPath()
    path.move(to: .init(x: p[0], y: p[1]))
    for i in stride(from: 2, to: p.count, by: 2) {
        path.line(to: .init(x: p[i], y: p[i+1]))
    }
    path.close()
    pigment(color).setFill()
    path.fill()
    return path
}
func ring(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ color: Int, _ thickness: CGFloat) {
    stroke(NSBezierPath(ovalIn: .init(x:x-w, y:y-w, width:2*w, height:2*w)), color, thickness)
}
func render(_ side: Int) -> Data {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = ctx
    let factor = CGFloat(side) / 1024
    ctx.cgContext.scaleBy(x: factor, y: factor)
    let tile = NSBezierPath(roundedRect: .init(x: 100,y: 100,width: 824,height: 824), xRadius: 187,yRadius: 187)
    NSGraphicsContext.saveGraphicsState()
    let shade = NSShadow()
    shade.shadowOffset = .init(width: 0, height: -8*factor)
    shade.shadowBlurRadius = 19 * factor
    shade.shadowColor = .black.withAlphaComponent(0.45)
    shade.set()
    pigment(0x030c24).setFill()
    tile.fill()
    NSGraphicsContext.restoreGraphicsState()
    NSGradient(colors:[pigment(0x07142e),pigment(0x192156),pigment(0x1168ae)])!.draw(in:tile,angle:54)
    stroke(tile, 0x537390, 5)
    tile.addClip()
    // Speed lines taper into the corners. Negative space isolates the blade.
    paint(0x274681, 85,320, 473,625, 213,466, 884,982, 542,622, 857,823, 438,482)
    paint(0x2494b8, 90,257, 397,510, 349,432, 585,586, 282,329)
    paint(0x62e5ff, 124,438, 388,628, 311,584)
    ring(509,506,296,0x111d3a,90)
    ring(509,506,296,0xe13720,74)
    ring(509,506,272,0xff7419,28)
    ring(509,506,257,0xffb318,7)
    paint(0xff5513,89,275,412,564,305,450,735,742,450,455)
    paint(0xe23919,580,511,946,751,803,603,851,633,448,353)
    paint(0xffad18,150,291,333,411,242,329)
    paint(0xffbc2d,582,452,886,653,721,525,801,571)
    paint(0x86faff,430,102,920,524,739,335)
    paint(0x2799cd,572,143,853,344,773,275)
    ctx.cgContext.translateBy(x:512,y:512)
    ctx.cgContext.rotate(by:-0.735)
    let ink = 0x07122c
    ring(0,-340,66,ink,62)
    ring(0,-340,66,0xff9f12,34)
    ring(0,-340,74,0xffe576,13)
    let handle=paint(0xffb00f,-50,-279,52,-279,52,10,-50,10)
    stroke(handle,ink,22)
    paint(0xffed9b,-39,-262,-17,-262,-17,-15,-39,-15)
    if side>=64 {
        for i in 0...3 {
            let y = CGFloat(-241 + i*44)
            paint(0x542114,-41,y,44,y+27,44,y+42,-41,y+12)
        }
    }
    let blade=paint(0xffcf33,0,459,93,169,254,222,106,-4,0,-72,-106,-4,-254,222,-93,169)
    stroke(blade,ink,37)
    paint(0xffe975,0,456,0,-44,-96,2,-250,219,-89,152)
    paint(0xfffcdd,0,456,-74,124,-250,219,-89,152)
    paint(0xffb109,0,452,0,-49,99,4,248,218,84,141)
    paint(0xf07710,0,450,0,-49,35,2)
    paint(0xffe332,0,-29,95,19,248,218,149,43)
    paint(0xfff9c5,248,218,97,169,57,107)
    paint(0xfffffd,-250,219,-155,81,-111,57)
    paint(0x07132b,0,166,41,56,0,-11,-41,56)
    paint(0x6cffff,0,125,23,55,0,16,-22,55)
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])!
}
for base in [16, 32, 128, 256, 512] {
    for scale in [1,2] {
        let name = "icon_\(base)x\(base)" + (scale == 2 ? "@2x" : "") + ".png"
        try render(base*scale).write(to: URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent(name))
    }
}
