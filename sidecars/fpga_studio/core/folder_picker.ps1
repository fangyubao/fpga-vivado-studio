param(
    [string]$InitialDir = "",
    [string]$Title = "选择 FPGA 工程文件夹 (可在顶部地址栏或下方直接输入/粘贴路径)",
    [switch]$TestOnly
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$csCode = @'
using System;
using System.Runtime.InteropServices;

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

public class ModernFolderPicker {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(
        [In] string pszPath,
        [In] IntPtr pbc,
        [In, MarshalAs(UnmanagedType.LPStruct)] Guid riid,
        [Out, MarshalAs(UnmanagedType.Interface)] out IShellItem ppv);

    public static string Pick(IntPtr ownerHwnd, string initialDir, string title) {
        var dlg = (IFileOpenDialog)(new FileOpenDialogRCW());
        // FOS_PICKFOLDERS (0x20) | FOS_FORCEFILESYSTEM (0x40) | FOS_PATHMUSTEXIST (0x800)
        dlg.SetOptions(0x20 | 0x40 | 0x800);
        if (!string.IsNullOrEmpty(title)) dlg.SetTitle(title);
        dlg.SetOkButtonLabel("选择此文件夹");
        if (!string.IsNullOrEmpty(initialDir) && System.IO.Directory.Exists(initialDir)) {
            try {
                IShellItem dirItem;
                SHCreateItemFromParsingName(initialDir, IntPtr.Zero, typeof(IShellItem).GUID, out dirItem);
                dlg.SetFolder(dirItem);
            } catch {}
        }
        int hr = dlg.Show(ownerHwnd);
        if (hr != 0) return "";
        IShellItem item;
        dlg.GetResult(out item);
        string path;
        item.GetDisplayName(0x80058000, out path); // SIGDN_FILESYSPATH
        return path ?? "";
    }
}
'@

Add-Type -TypeDefinition $csCode -Language CSharp
Add-Type -AssemblyName System.Windows.Forms

if ($TestOnly) {
    Write-Output "COMPILE_OK"
    exit 0
}

# Create a TopMost owner window so the Explorer folder dialog always pops up in front of Antigravity on every click
$topForm = New-Object System.Windows.Forms.Form
$topForm.TopMost = $true
$topForm.ShowInTaskbar = $false
$topForm.WindowState = [System.Windows.Forms.FormWindowState]::Minimized
$topForm.Show()
$topForm.WindowState = [System.Windows.Forms.FormWindowState]::Normal
$topForm.Width = 1
$topForm.Height = 1
$topForm.Opacity = 0.01
$topForm.Activate()

try {
    $selected = [ModernFolderPicker]::Pick($topForm.Handle, $InitialDir, $Title)
    if ($selected) {
        Write-Output $selected
    }
} finally {
    $topForm.Close()
    $topForm.Dispose()
}
