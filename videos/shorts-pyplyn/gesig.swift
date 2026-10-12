// Gesigte in rame, met macOS se Vision-raamwerk — plaaslik, deterministies, gratis.
//
// Gemini kan sê OF daar 'n aanbieder is, maar nie WAAR nie: op 2026-09-27 het hy
// AP op x=0,50 geplaas waar hy op 0,38 sit, en die 9:16-snit het sy gesig by die
// rand afgesny. Vision se kassie is op die pixel af.
//
//   swiftc -O gesig.swift -o gesig && ./gesig raam1.jpg raam2.jpg ...
// Een JSON-reël per raam; x/y is die kassie se middel, 0..1 van links/bo.
import AppKit
import Foundation
import Vision

for pad in CommandLine.arguments.dropFirst() {
    var gesigte: [String] = []
    if let beeld = NSImage(contentsOfFile: pad),
       let cg = beeld.cgImage(forProposedRect: nil, context: nil, hints: nil) {
        let versoek = VNDetectFaceRectanglesRequest()
        try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([versoek])
        for g in versoek.results ?? [] {
            let b = g.boundingBox   // Vision se oorsprong is onder-links
            gesigte.append(String(format: "{\"x\":%.4f,\"y\":%.4f,\"w\":%.4f,\"h\":%.4f}",
                                  b.midX, 1 - b.midY, b.width, b.height))
        }
    }
    print("{\"pad\":\"\(pad)\",\"gesigte\":[\(gesigte.joined(separator: ","))]}")
}
