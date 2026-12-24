using System;
using System.IO;
using System.Xml;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
class RenderIcon {
    [STAThread] static void Main(string[] args) {
        var doc=new XmlDocument(); doc.Load(args[0]);
        BitmapSource artwork=null;
        if(doc.DocumentElement.ChildNodes.Count==1 && doc.DocumentElement.FirstChild.LocalName=="image"){
            var el=(XmlElement)doc.DocumentElement.FirstChild;
            var url=el.GetAttribute("href");
            const string prefix="data:image/png;base64,";
            if(!url.StartsWith(prefix,StringComparison.Ordinal)||url.Length>16000000)throw new InvalidDataException("Expected inline PNG");
            using(var src=new MemoryStream(Convert.FromBase64String(url.Substring(prefix.Length)))){
                var decoder=new PngBitmapDecoder(src,BitmapCreateOptions.PreservePixelFormat,BitmapCacheOption.OnLoad);
                var frame=decoder.Frames[0];
                if(frame.PixelWidth!=frame.PixelHeight||frame.PixelWidth>4096)throw new InvalidDataException("Square icon expected");
                artwork=new FormatConvertedBitmap(frame,PixelFormats.Pbgra32,null,0);
                artwork.Freeze();
            }
        }
        using(var file = new BinaryWriter(File.Create(args[1]))) {
            int[] sizes = {16,24,32,48,64,128,256};
            file.Write((ushort)0);file.Write((ushort)1);file.Write((ushort)sizes.Length);
            var offset = 6+16*sizes.Length;
            foreach(int n in sizes){
                var v=new DrawingVisual();
                RenderOptions.SetBitmapScalingMode(v,BitmapScalingMode.HighQuality);
                using(var dc=v.RenderOpen()){
                    if(artwork!=null){
                        dc.DrawImage(artwork,new Rect(0,0,n,n));
                    }else{
                    dc.PushTransform(new ScaleTransform(n/64.0,n/64.0));
                    foreach(XmlElement el in doc.DocumentElement.ChildNodes){
                        var b=(Brush)new BrushConverter().ConvertFromString(el.GetAttribute("fill"));
                        if(el.Name=="rect") dc.DrawRoundedRectangle(b,null,new Rect(1,1,62,62),17,17);
                        else dc.DrawGeometry(b,null,Geometry.Parse(el.GetAttribute("d")));
                    }
                    dc.Pop();
                    }
                }
                var bmp = new RenderTargetBitmap(n,n,96,96,PixelFormats.Pbgra32);
                bmp.Render(v);
                var png=new PngBitmapEncoder(); png.Frames.Add(BitmapFrame.Create(bmp));
                var mem=new MemoryStream(); png.Save(mem); byte[] data=mem.ToArray();
                file.Write((byte)n);file.Write((byte)n);file.Write((ushort)0);
                file.Write((ushort)1);file.Write((ushort)32);
                file.Write(data.Length);file.Write(offset);
                var save=file.BaseStream.Position;file.BaseStream.Position=offset;
                file.Write(data);offset+=data.Length;file.BaseStream.Position=save;
            }
        }
    }
}
