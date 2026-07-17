import { Editor } from './components/Editor';
import { ThemeProvider } from './contexts/ThemeContext';

function App() {
    return (
        <ThemeProvider>
            <div className="h-dvh min-h-0 flex flex-col overflow-hidden">
                <Editor />
            </div>
        </ThemeProvider>
    );
}

export default App;