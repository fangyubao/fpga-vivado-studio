using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

[ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
class FileOpenDialogRCW {}

[ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IFileOpenDialog {
    [PreserveSig] int Show([In] IntPtr parent);
    void SetFileTypes();
    void SetFileTypeIndex();
    void GetFileTypeIndex();
    void Advise();
    void Unadvise();
    void SetOptions([In] uint fos);
    void GetOptions();
    void SetDefaultFolder([In, MarshalAs(UnmanagedType.Interface)] IShellItem psi);
    void SetFolder([In, MarshalAs(UnmanagedType.Interface)] IShellItem psi);
    void GetFolder();
    void GetCurrentSelection();
    void SetFileName([In, MarshalAs(UnmanagedType.LPWStr)] string pszName);
    void GetFileName();
    void SetTitle([In, MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
    void SetOkButtonLabel([In, MarshalAs(UnmanagedType.LPWStr)] string pszText);
    void SetFileNameLabel();
    void GetResult([MarshalAs(UnmanagedType.Interface)] out IShellItem ppsi);
}

[ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IShellItem {
    void BindToHandler();
    void GetParent();
    void GetDisplayName([In] uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
}

public class Program {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(
        [In] string pszPath,
        [In] IntPtr pbc,
        [In, MarshalAs(UnmanagedType.LPStruct)] Guid riid,
        [Out, MarshalAs(UnmanagedType.Interface)] out IShellItem ppv);

    [STAThread]
    public static int Main(string[] args) {
        Console.OutputEncoding = Encoding.UTF8;
        if (args.Length > 0 && args[0] == "--test") {
            Console.WriteLine("NATIVE_EXE_OK");
            return 0;
        }
        string initialDir = args.Length > 0 ? args[0] : "";
        string title = args.Length > 1 ? args[1] : "选择 FPGA 工程文件夹 (支持在顶部地址栏或底部输入框直接输入/粘贴路径)";

        using (Form topForm = new Form()) {
            topForm.TopMost = true;
            topForm.ShowInTaskbar = false;
            topForm.FormBorderStyle = FormBorderStyle.None;
            topForm.StartPosition = FormStartPosition.Manual;
            topForm.Location = new System.Drawing.Point(-2000, -2000);
            topForm.Size = new System.Drawing.Size(1, 1);
            topForm.Show();
            topForm.Activate();

            var dlg = (IFileOpenDialog)(new FileOpenDialogRCW());
            dlg.SetOptions(0x20 | 0x40 | 0x800); // FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST
            dlg.SetTitle(title);
            dlg.SetOkButtonLabel("选择此文件夹");
            if (!string.IsNullOrEmpty(initialDir) && Directory.Exists(initialDir)) {
                try {
                    IShellItem dirItem;
                    SHCreateItemFromParsingName(initialDir, IntPtr.Zero, typeof(IShellItem).GUID, out dirItem);
                    dlg.SetFolder(dirItem);
                } catch {}
            }
            int hr = dlg.Show(topForm.Handle);
            if (hr != 0) return 0;
            IShellItem item;
            dlg.GetResult(out item);
            string path;
            item.GetDisplayName(0x80058000, out path);
            if (!string.IsNullOrEmpty(path)) {
                Console.WriteLine(path);
            }
        }
        return 0;
    }
}
